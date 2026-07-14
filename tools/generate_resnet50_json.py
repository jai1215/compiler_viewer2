#!/usr/bin/env python3
"""
Generate a realistic ResNet-50-like graph.json for Compiler Viewer testing.

This script generates a synthetic graph that mirrors the ResNet-50 architecture
with proper tensor shapes and operation types. It is used as the primary
validation dataset since direct TFLite parsing requires the flatbuffers package.

Usage:
    python generate_resnet50_json.py [output_path]
"""

import json
import sys
from pathlib import Path


def make_tensor(idx: int, name: str, shape: list, dtype: str = "FLOAT32",
                is_constant: bool = False, buffer_index: int = 0) -> dict:
    return {
        "id": f"tensor-{idx}",
        "index": idx,
        "name": name,
        "shape": shape,
        "dtype": dtype,
        "isConstant": is_constant,
        "bufferIndex": buffer_index,
        "producer": None,
        "consumers": [],
        "quantization": {"scale": [], "zeroPoint": [], "quantizedDimension": None},
    }


def make_op(idx: int, op_type: str, name: str, inputs: list, outputs: list,
            options: dict = None) -> dict:
    return {
        "id": f"op-{idx}",
        "index": idx,
        "name": name,
        "type": op_type,
        "inputs": [f"tensor-{i}" for i in inputs],
        "outputs": [f"tensor-{i}" for i in outputs],
        "options": options or {},
    }


def generate_resnet50() -> dict:
    tensors = []
    operations = []

    t = 0  # tensor index counter
    o = 0  # op index counter

    def T(name, shape, is_const=False, buf=0):
        nonlocal t
        ten = make_tensor(t, name, shape, "FLOAT32", is_const, buf)
        tensors.append(ten)
        result = t
        t += 1
        return result

    def WT(name, shape):
        """Weight tensor (constant)"""
        nonlocal t
        ten = make_tensor(t, name, shape, "FLOAT32", True, t + 1)
        tensors.append(ten)
        result = t
        t += 1
        return result

    def add_op(op_type, name, inputs, outputs, opts=None):
        nonlocal o
        op = make_op(o, op_type, name, inputs, outputs, opts)
        operations.append(op)
        o += 1

    # ── Input ──────────────────────────────────────────────────────────────
    inp = T("input", [1, 224, 224, 3])

    # ── Stage 1: Conv1 (7x7, stride 2) ───────────────────────────────────
    w1 = WT("conv1/weights", [64, 7, 7, 3])
    b1 = WT("conv1/bias", [64])
    conv1_out = T("conv1/Relu", [1, 112, 112, 64])
    add_op("CONV_2D", "CONV_2D_0", [inp, w1, b1], [conv1_out],
           {"padding": "SAME", "strideH": 2, "strideW": 2, "fusedActivation": "RELU"})

    # MaxPool 3x3 stride 2
    pool1_out = T("pool1/MaxPool", [1, 56, 56, 64])
    add_op("MAX_POOL_2D", "MAX_POOL_2D_1", [conv1_out], [pool1_out],
           {"padding": "VALID", "strideH": 2, "strideW": 2, "filterHeight": 3, "filterWidth": 3})

    # ── Block generator ───────────────────────────────────────────────────
    def bottleneck_block(input_tid, block_name, in_ch, mid_ch, out_ch,
                         h, w, stride=1, first=False):
        """ResNet-50 bottleneck block: 1x1 → 3x3 → 1x1 + skip."""
        nonlocal t, o

        # 1x1 conv
        w_1x1a = WT(f"{block_name}/bottleneck_v1/conv1/weights", [mid_ch, 1, 1, in_ch])
        b_1x1a = WT(f"{block_name}/bottleneck_v1/conv1/bias", [mid_ch])
        out_1x1a = T(f"{block_name}/bottleneck_v1/conv1/Relu", [1, h, w, mid_ch])
        add_op("CONV_2D", f"CONV_2D_{o}", [input_tid, w_1x1a, b_1x1a], [out_1x1a],
               {"padding": "SAME", "strideH": 1, "strideW": 1, "fusedActivation": "RELU"})

        # 3x3 conv (stride for downsampling blocks)
        nh, nw = (h + stride - 1) // stride, (w + stride - 1) // stride
        w_3x3 = WT(f"{block_name}/bottleneck_v1/conv2/weights", [mid_ch, 3, 3, mid_ch])
        b_3x3 = WT(f"{block_name}/bottleneck_v1/conv2/bias", [mid_ch])
        out_3x3 = T(f"{block_name}/bottleneck_v1/conv2/Relu", [1, nh, nw, mid_ch])
        add_op("CONV_2D", f"CONV_2D_{o}", [out_1x1a, w_3x3, b_3x3], [out_3x3],
               {"padding": "SAME", "strideH": stride, "strideW": stride, "fusedActivation": "RELU"})

        # 1x1 conv (expand)
        w_1x1b = WT(f"{block_name}/bottleneck_v1/conv3/weights", [out_ch, 1, 1, mid_ch])
        b_1x1b = WT(f"{block_name}/bottleneck_v1/conv3/bias", [out_ch])
        out_1x1b = T(f"{block_name}/bottleneck_v1/conv3/linear", [1, nh, nw, out_ch])
        add_op("CONV_2D", f"CONV_2D_{o}", [out_3x3, w_1x1b, b_1x1b], [out_1x1b],
               {"padding": "SAME", "strideH": 1, "strideW": 1, "fusedActivation": "NONE"})

        # Skip connection
        if first or stride != 1 or in_ch != out_ch:
            w_skip = WT(f"{block_name}/shortcut/weights", [out_ch, 1, 1, in_ch])
            b_skip = WT(f"{block_name}/shortcut/bias", [out_ch])
            skip_out = T(f"{block_name}/shortcut/Identity", [1, nh, nw, out_ch])
            add_op("CONV_2D", f"CONV_2D_{o}", [input_tid, w_skip, b_skip], [skip_out],
                   {"padding": "SAME", "strideH": stride, "strideW": stride, "fusedActivation": "NONE"})
            skip_tid = skip_out
        else:
            skip_tid = input_tid

        # Add
        add_out = T(f"{block_name}/bottleneck_v1/add", [1, nh, nw, out_ch])
        add_op("ADD", f"ADD_{o}", [out_1x1b, skip_tid], [add_out],
               {"fusedActivation": "RELU"})

        return add_out, nh, nw

    # ── Residual Blocks ───────────────────────────────────────────────────
    cur = pool1_out
    ch = 64
    h_cur, w_cur = 56, 56

    # Block 2 (64→256, ×3)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block1/unit_1", 64, 64, 256, 56, 56, stride=1, first=True)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block1/unit_2", 256, 64, 256, 56, 56)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block1/unit_3", 256, 64, 256, 56, 56)

    # Block 3 (256→512, ×4, stride 2)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block2/unit_1", 256, 128, 512, 56, 56, stride=2, first=True)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block2/unit_2", 512, 128, 512, 28, 28)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block2/unit_3", 512, 128, 512, 28, 28)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block2/unit_4", 512, 128, 512, 28, 28)

    # Block 4 (512→1024, ×6, stride 2)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block3/unit_1", 512, 256, 1024, 28, 28, stride=2, first=True)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block3/unit_2", 1024, 256, 1024, 14, 14)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block3/unit_3", 1024, 256, 1024, 14, 14)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block3/unit_4", 1024, 256, 1024, 14, 14)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block3/unit_5", 1024, 256, 1024, 14, 14)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block3/unit_6", 1024, 256, 1024, 14, 14)

    # Block 5 (1024→2048, ×3, stride 2)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block4/unit_1", 1024, 512, 2048, 14, 14, stride=2, first=True)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block4/unit_2", 2048, 512, 2048, 7, 7)
    cur, h_cur, w_cur = bottleneck_block(cur, "resnet_v1_50/block4/unit_3", 2048, 512, 2048, 7, 7)

    # ── Global Average Pooling ────────────────────────────────────────────
    gap_out = T("resnet_v1_50/pool5", [1, 1, 1, 2048])
    add_op("AVERAGE_POOL_2D", f"AVERAGE_POOL_2D_{o}", [cur], [gap_out],
           {"padding": "VALID", "strideH": 7, "strideW": 7, "filterHeight": 7, "filterWidth": 7})

    # Squeeze (reshape)
    squeeze_out = T("resnet_v1_50/pool5/squeezed", [1, 2048])
    add_op("RESHAPE", f"RESHAPE_{o}", [gap_out], [squeeze_out], {"newShape": [1, 2048]})

    # ── FC + Softmax ──────────────────────────────────────────────────────
    w_fc = WT("resnet_v1_50/logits/weights", [1000, 2048])
    b_fc = WT("resnet_v1_50/logits/bias", [1000])
    fc_out = T("resnet_v1_50/logits/BiasAdd", [1, 1000])
    add_op("FULLY_CONNECTED", f"FULLY_CONNECTED_{o}", [squeeze_out, w_fc, b_fc], [fc_out],
           {"fusedActivation": "NONE"})

    softmax_out = T("output_score", [1, 1000])
    add_op("SOFTMAX", f"SOFTMAX_{o}", [fc_out], [softmax_out], {"beta": 1.0})

    # ── Build producer / consumer maps ───────────────────────────────────
    tensor_by_id = {ten["id"]: ten for ten in tensors}
    for op in operations:
        for tid in op["outputs"]:
            if tid in tensor_by_id:
                tensor_by_id[tid]["producer"] = op["id"]
        for tid in op["inputs"]:
            if tid in tensor_by_id:
                tensor_by_id[tid]["consumers"].append(op["id"])

    graph = {
        "schemaVersion": "1.0",
        "model": {
            "name": "resnet50",
            "format": "TFLite",
        },
        "subgraphs": [
            {
                "id": "subgraph-0",
                "name": "main",
                "inputs": [tensors[0]["id"]],
                "outputs": [tensors[-1]["id"]],
                "operations": operations,
                "tensors": tensors,
            }
        ],
    }

    return graph


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else "samples/resnet50/graph.json"
    print(f"Generating ResNet-50 graph.json → {out_path}")
    graph = generate_resnet50()
    sg = graph["subgraphs"][0]
    print(f"  Operations: {len(sg['operations'])}")
    print(f"  Tensors:    {len(sg['tensors'])}")

    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(graph, f, indent=2, ensure_ascii=False)

    size_kb = Path(out_path).stat().st_size / 1024
    print(f"  File size:  {size_kb:.1f} KB")
    print("Done.")


if __name__ == "__main__":
    main()
