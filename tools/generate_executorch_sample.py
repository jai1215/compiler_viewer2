#!/usr/bin/env python3
"""
Generate a synthetic ExecuTorch-style graph.json sample.

This produces a realistic MobileNet-V2-like ExecuTorch computation graph
with aten ops (convolution, batch_norm, hardswish, etc.) so the viewer
can be tested without a real .pte file.

Usage:
    python tools/generate_executorch_sample.py
"""

import json
from pathlib import Path

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_tensor(idx, name, shape, dtype="FLOAT32", is_constant=False, producer=None, consumers=None):
    return {
        "id": f"tensor-{idx}",
        "index": idx,
        "name": name,
        "shape": shape,
        "dtype": dtype,
        "isConstant": is_constant,
        "bufferIndex": idx + 1 if is_constant else 0,
        "isVariable": False,
        "producer": producer,
        "consumers": consumers or [],
        "quantization": {"scale": [], "zeroPoint": [], "quantizedDimension": None},
    }


def _make_op(idx, op_type, name, inputs, outputs, options=None):
    return {
        "id": f"op-0-{idx}",
        "index": idx,
        "name": name,
        "type": op_type,
        "inputs": inputs,
        "outputs": outputs,
        "options": options or {},
    }


# ---------------------------------------------------------------------------
# Build a MobileNet-V2-like ExecuTorch graph
# ---------------------------------------------------------------------------

def build_mobilenet_v2_executorch():
    tensors = []
    ops = []
    t_idx = 0  # tensor counter
    op_idx = 0  # op counter

    def new_tensor(name, shape, dtype="FLOAT32", is_constant=False):
        nonlocal t_idx
        tid = f"tensor-{t_idx}"
        tensors.append(_make_tensor(t_idx, name, shape, dtype, is_constant))
        t_idx += 1
        return tid

    def new_op(op_type, name, inputs, outputs, **options):
        nonlocal op_idx
        op = _make_op(op_idx, op_type, f"{name}_{op_idx}", inputs, outputs, options or {})
        ops.append(op)
        op_id = op["id"]
        op_idx += 1
        return op_id

    def update_producer(tid):
        for t in tensors:
            if t["id"] == tid:
                t["producer"] = ops[-1]["id"] if ops else None
                return

    def add_consumer(tid, op_id):
        for t in tensors:
            if t["id"] == tid:
                if op_id not in t["consumers"]:
                    t["consumers"].append(op_id)
                return

    # ── Input ──────────────────────────────────────────────────────────────
    input_id = new_tensor("input", [1, 3, 224, 224], "FLOAT32")
    graph_inputs = [input_id]

    # Helper: conv block
    def conv_block(x_id, x_shape, out_c, k, s, p, name_prefix, groups=1):
        in_c = x_shape[1]
        # Weight
        w_shape = [out_c, in_c // groups, k, k]
        w_id = new_tensor(f"{name_prefix}.weight", w_shape, "FLOAT32", is_constant=True)
        # Bias
        b_id = new_tensor(f"{name_prefix}.bias", [out_c], "FLOAT32", is_constant=True)
        # Output activation
        out_h = (x_shape[2] + 2 * p - k) // s + 1
        out_w = (x_shape[3] + 2 * p - k) // s + 1
        y_id = new_tensor(f"{name_prefix}.out", [1, out_c, out_h, out_w])
        op_id = new_op(
            "CONVOLUTION", "convolution",
            inputs=[x_id, w_id, b_id], outputs=[y_id],
            stride=[s, s], padding=[p, p], dilation=[1, 1], groups=groups
        )
        update_producer(y_id)
        for tid in [x_id, w_id, b_id]:
            add_consumer(tid, op_id)
        return y_id, [1, out_c, out_h, out_w]

    def bn_block(x_id, c, name_prefix):
        w_id = new_tensor(f"{name_prefix}.weight", [c], "FLOAT32", is_constant=True)
        b_id = new_tensor(f"{name_prefix}.bias", [c], "FLOAT32", is_constant=True)
        rm_id = new_tensor(f"{name_prefix}.running_mean", [c], "FLOAT32", is_constant=True)
        rv_id = new_tensor(f"{name_prefix}.running_var", [c], "FLOAT32", is_constant=True)
        shape_in = next(t["shape"] for t in tensors if t["id"] == x_id)
        y_id = new_tensor(f"{name_prefix}.out", shape_in)
        op_id = new_op("BATCH_NORM", "native_batch_norm",
                       inputs=[x_id, w_id, b_id, rm_id, rv_id], outputs=[y_id],
                       eps=1e-5, momentum=0.1)
        update_producer(y_id)
        for tid in [x_id, w_id, b_id, rm_id, rv_id]:
            add_consumer(tid, op_id)
        return y_id

    def hardswish(x_id, name_prefix):
        shape_in = next(t["shape"] for t in tensors if t["id"] == x_id)
        y_id = new_tensor(f"{name_prefix}.out", shape_in)
        op_id = new_op("HARDSWISH", "hardswish_", inputs=[x_id], outputs=[y_id])
        update_producer(y_id)
        add_consumer(x_id, op_id)
        return y_id

    def relu6(x_id, name_prefix):
        shape_in = next(t["shape"] for t in tensors if t["id"] == x_id)
        y_id = new_tensor(f"{name_prefix}.out", shape_in)
        op_id = new_op("RELU6", "relu6", inputs=[x_id], outputs=[y_id])
        update_producer(y_id)
        add_consumer(x_id, op_id)
        return y_id

    def add_residual(a_id, b_id, name_prefix):
        shape = next(t["shape"] for t in tensors if t["id"] == a_id)
        y_id = new_tensor(f"{name_prefix}.out", shape)
        op_id = new_op("ADD", "add", inputs=[a_id, b_id], outputs=[y_id])
        update_producer(y_id)
        add_consumer(a_id, op_id)
        add_consumer(b_id, op_id)
        return y_id

    # ── First conv stem (conv1 → bn1 → hardswish) ──────────────────────────
    x, xshape = conv_block(input_id, [1, 3, 224, 224], 16, k=3, s=2, p=1, name_prefix="features.0.0")
    x = bn_block(x, 16, "features.0.1")
    x = hardswish(x, "features.0.hs")
    xshape = [1, 16, 112, 112]

    # ── Inverted residual blocks (simplified MobileNetV2-like) ──────────────
    # Block 1: expansion=1, in=16, out=16, s=1
    def inv_res(x_id, in_shape, expand_c, out_c, stride, name_prefix):
        in_c = in_shape[1]
        mid_c = in_c * expand_c if expand_c > 1 else in_c
        skip = (stride == 1 and in_c == out_c)
        cur = x_id
        cur_shape = in_shape
        # Expansion conv (if expand > 1)
        if expand_c > 1:
            cur, cur_shape = conv_block(cur, cur_shape, mid_c, k=1, s=1, p=0, name_prefix=f"{name_prefix}.pw")
            cur = bn_block(cur, mid_c, f"{name_prefix}.pw_bn")
            cur = relu6(cur, f"{name_prefix}.pw_act")
        # Depthwise conv
        cur, cur_shape = conv_block(cur, cur_shape, mid_c, k=3, s=stride, p=1, name_prefix=f"{name_prefix}.dw", groups=mid_c)
        cur = bn_block(cur, mid_c, f"{name_prefix}.dw_bn")
        cur = relu6(cur, f"{name_prefix}.dw_act")
        # Pointwise projection
        cur, cur_shape = conv_block(cur, cur_shape, out_c, k=1, s=1, p=0, name_prefix=f"{name_prefix}.proj")
        cur = bn_block(cur, out_c, f"{name_prefix}.proj_bn")
        # Residual
        if skip:
            cur = add_residual(x_id, cur, f"{name_prefix}.res")
        return cur, [1, out_c, cur_shape[2], cur_shape[3]]

    xshape = [1, 16, 112, 112]
    x, xshape = inv_res(x, xshape, 1, 16, 1, "block_0")
    x, xshape = inv_res(x, xshape, 6, 24, 2, "block_1")
    x, xshape = inv_res(x, xshape, 6, 24, 1, "block_2")
    x, xshape = inv_res(x, xshape, 6, 32, 2, "block_3")
    x, xshape = inv_res(x, xshape, 6, 32, 1, "block_4")
    x, xshape = inv_res(x, xshape, 6, 32, 1, "block_5")
    x, xshape = inv_res(x, xshape, 6, 64, 2, "block_6")
    x, xshape = inv_res(x, xshape, 6, 64, 1, "block_7")
    x, xshape = inv_res(x, xshape, 6, 64, 1, "block_8")
    x, xshape = inv_res(x, xshape, 6, 64, 1, "block_9")
    x, xshape = inv_res(x, xshape, 6, 96, 1, "block_10")
    x, xshape = inv_res(x, xshape, 6, 96, 1, "block_11")
    x, xshape = inv_res(x, xshape, 6, 96, 1, "block_12")
    x, xshape = inv_res(x, xshape, 6, 160, 2, "block_13")
    x, xshape = inv_res(x, xshape, 6, 160, 1, "block_14")
    x, xshape = inv_res(x, xshape, 6, 160, 1, "block_15")
    x, xshape = inv_res(x, xshape, 6, 320, 1, "block_16")

    # ── Head conv ───────────────────────────────────────────────────────────
    x, xshape = conv_block(x, xshape, 1280, k=1, s=1, p=0, name_prefix="conv_head")
    x = bn_block(x, 1280, "conv_head_bn")
    x = hardswish(x, "conv_head_hs")

    # ── Adaptive avg pool ────────────────────────────────────────────────────
    pool_out = new_tensor("pool_out", [1, 1280, 1, 1])
    op_id = new_op("ADAPTIVE_AVG_POOL2D", "adaptive_avg_pool2d",
                   inputs=[x], outputs=[pool_out], output_size=[1, 1])
    update_producer(pool_out)
    add_consumer(x, op_id)
    x = pool_out

    # ── Flatten ──────────────────────────────────────────────────────────────
    flat_out = new_tensor("flat_out", [1, 1280])
    op_id = new_op("FLATTEN", "flatten", inputs=[x], outputs=[flat_out], start_dim=1, end_dim=-1)
    update_producer(flat_out)
    add_consumer(x, op_id)
    x = flat_out

    # ── Classifier ──────────────────────────────────────────────────────────
    cls_w = new_tensor("classifier.weight", [1000, 1280], "FLOAT32", is_constant=True)
    cls_b = new_tensor("classifier.bias", [1000], "FLOAT32", is_constant=True)
    logits = new_tensor("logits", [1, 1000])
    op_id = new_op("ADDMM", "addmm", inputs=[cls_b, x, cls_w], outputs=[logits])
    update_producer(logits)
    for tid in [cls_b, x, cls_w]:
        add_consumer(tid, op_id)

    # ── Output ───────────────────────────────────────────────────────────────
    graph_outputs = [logits]

    subgraph = {
        "id": "subgraph-0",
        "name": "forward",
        "inputs": graph_inputs,
        "outputs": graph_outputs,
        "operations": ops,
        "tensors": tensors,
    }

    return {
        "schemaVersion": "1.0",
        "model": {
            "name": "mobilenet_v2",
            "format": "ExecuTorch",
            "executorchVersion": 0,
        },
        "subgraphs": [subgraph],
    }


# ---------------------------------------------------------------------------
# Write sample JSON
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    out_dir = Path(__file__).parent.parent / "samples" / "executorch"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "graph.json"

    print("Generating synthetic ExecuTorch MobileNet-V2 graph…")
    data = build_mobilenet_v2_executorch()

    sg = data["subgraphs"][0]
    print(f"  Ops:     {len(sg['operations'])}")
    print(f"  Tensors: {len(sg['tensors'])}")

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print(f"Written:  {out_path}  ({out_path.stat().st_size:,} bytes)")
