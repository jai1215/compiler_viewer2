#!/usr/bin/env python3
"""
ExecuTorch (.pte) → graph.json converter for Compiler Viewer.

Supports:
  - ExecuTorch .pte files (FlatBuffer, identifier "ET-M" or extended header "FH01")
  - Standard PyTorch .pt files via torch (optional; falls back to metadata-only)

Usage:
    python executorch_to_json.py <input.pte> <output.json>
    python executorch_to_json.py <input.pt>  <output.json>

Requirements (core, no extras needed for .pte):
    Pure Python – no external dependencies for .pte parsing.

Optional (for .pt inspection):
    pip install torch
"""

import sys
import json
import struct
import argparse
from pathlib import Path
from typing import Optional

# ---------------------------------------------------------------------------
# ExecuTorch data-type maps
# ---------------------------------------------------------------------------

# ScalarType enum (executorch/schema/program.fbs)
SCALAR_TYPE_MAP: dict[int, str] = {
    0: "UINT8",
    1: "INT8",
    2: "INT16",
    3: "INT32",
    4: "INT64",
    5: "FLOAT16",
    6: "FLOAT32",
    7: "FLOAT64",
    8: "COMPLEX32",   # ComplexHalf
    9: "COMPLEX64",   # ComplexFloat
    10: "COMPLEX128", # ComplexDouble
    11: "BOOL",
    12: "QINT8",
    13: "QUINT8",
    14: "QINT32",
    15: "BFLOAT16",
    16: "QUINT4X2",
    17: "QUINT2X4",
    18: "BITS1X8",
    19: "BITS2X4",
    20: "BITS4X2",
    21: "BITS8",
    22: "BITS16",
}

# EValue union val type tags
EVALUE_VAL_TYPE: dict[int, str] = {
    0: "None",
    1: "Tensor",
    2: "String",
    3: "Double",
    4: "Int",
    5: "Bool",
    6: "BoolList",
    7: "DoubleList",
    8: "IntList",
    9: "TensorList",
    10: "RawList",
    11: "OptionalTensorList",
}

# InstrArgs union type tags
INSTR_ARGS_TYPE: dict[int, str] = {
    1: "KernelCall",
    2: "DelegateCall",
    3: "MoveOrCopy",
    4: "JumpFalseId",
    5: "JumpId",
    6: "FreeCall",
}

# ExecuTorch FlatBuffer identifiers
ET_FB_IDENTIFIER = b"ET-M"
ET_EXTENDED_MAGIC = b"FH01"

# ---------------------------------------------------------------------------
# FlatBuffer low-level helpers (shared with tflite_to_json pattern)
# ---------------------------------------------------------------------------

def _read_u32(buf: bytes, offset: int) -> int:
    return struct.unpack_from("<I", buf, offset)[0]

def _read_i32(buf: bytes, offset: int) -> int:
    return struct.unpack_from("<i", buf, offset)[0]

def _read_u64(buf: bytes, offset: int) -> int:
    return struct.unpack_from("<Q", buf, offset)[0]

def _read_i64(buf: bytes, offset: int) -> int:
    return struct.unpack_from("<q", buf, offset)[0]

def _read_i8(buf: bytes, offset: int) -> int:
    return struct.unpack_from("<b", buf, offset)[0]

def _read_u8(buf: bytes, offset: int) -> int:
    return struct.unpack_from("<B", buf, offset)[0]

def _read_bool(buf: bytes, offset: int) -> bool:
    return struct.unpack_from("<B", buf, offset)[0] != 0

def _read_double(buf: bytes, offset: int) -> float:
    return struct.unpack_from("<d", buf, offset)[0]

def _read_string(buf: bytes, offset: int) -> str:
    length = _read_u32(buf, offset)
    try:
        return buf[offset + 4: offset + 4 + length].decode("utf-8", errors="replace")
    except Exception:
        return ""

def _read_vector_of_offsets(buf: bytes, offset: int) -> list[int]:
    """Read FlatBuffer vector of relative offsets → absolute positions."""
    length = _read_u32(buf, offset)
    result = []
    for i in range(length):
        elem_offset = offset + 4 + i * 4
        ref = _read_u32(buf, elem_offset)
        result.append(elem_offset + ref)
    return result

def _read_vector_of_i32(buf: bytes, offset: int) -> list[int]:
    length = _read_u32(buf, offset)
    return [_read_i32(buf, offset + 4 + i * 4) for i in range(length)]

def _read_vector_of_u8(buf: bytes, offset: int) -> list[int]:
    length = _read_u32(buf, offset)
    return list(buf[offset + 4: offset + 4 + length])

def _vtable_field(buf: bytes, table_offset: int, field_id: int) -> Optional[int]:
    """Return absolute offset of a field via vtable, or None if absent."""
    vtable_ref = _read_i32(buf, table_offset)
    vtable_offset = table_offset - vtable_ref
    vtable_size = struct.unpack_from("<H", buf, vtable_offset)[0]
    slot = 4 + field_id * 2
    if slot + 2 > vtable_size:
        return None
    field_off = struct.unpack_from("<H", buf, vtable_offset + slot)[0]
    if field_off == 0:
        return None
    return table_offset + field_off

# ---------------------------------------------------------------------------
# ExecuTorch .pte file format detection
# ---------------------------------------------------------------------------

def _find_flatbuffer_start(buf: bytes) -> int:
    """
    Detect where the FlatBuffer data begins inside a .pte file.

    ExecuTorch supports two layouts:
    1. Standard: flat FlatBuffer with identifier "ET-M" at bytes [4:8].
    2. Extended header (newer): starts with a custom 32-byte header whose
       magic is "FH01" at bytes [4:8], followed by the FlatBuffer data at
       the offset stored in bytes [8:16].
    """
    if len(buf) < 8:
        raise ValueError("File is too small to be a valid .pte")

    # Check extended header
    if buf[4:8] == ET_EXTENDED_MAGIC:
        # Layout: [4 bytes ignored][4 bytes 'FH01'][8 bytes flatbuffer_offset]
        # [8 bytes flatbuffer_size][8 bytes segment_base_offset]
        if len(buf) >= 16:
            fb_offset = _read_u64(buf, 8)
            return int(fb_offset)

    # Standard FlatBuffer with ET-M or ET12 identifier
    if buf[4:8] in (ET_FB_IDENTIFIER, b"ET12"):
        return 0

    # Fallback: try treating the whole buffer as standard FlatBuffer
    return 0


# ---------------------------------------------------------------------------
# ExecuTorch Program FlatBuffer parser
# ---------------------------------------------------------------------------

class ExecuTorchParser:
    """
    Pure-Python parser for ExecuTorch .pte FlatBuffer files.

    Schema reference: executorch/schema/program.fbs
    """

    def __init__(self, buf: bytes):
        self.buf = buf
        self.fb_start = _find_flatbuffer_start(buf)
        # FlatBuffer root offset is a u32 at the very start of the FB data
        root_ref = _read_u32(buf, self.fb_start)
        self.program_offset = self.fb_start + root_ref
        self.is_newer_schema = self._detect_schema_version()

    def _detect_schema_version(self) -> bool:
        # Get first ExecutionPlan offset
        # Program slot 1 (Offset 6) is ExecutionPlan vector
        try:
            # Simple vtable lookup for ExecutionPlan vector
            vtable_ref = _read_i32(self.buf, self.program_offset)
            vtable_pos = self.program_offset - vtable_ref
            
            # Read vector offset slot (slot 1 -> Offset 6)
            offset_val = struct.unpack_from('<H', self.buf, vtable_pos + 6)[0]
            if offset_val == 0:
                return False
            
            plan_vec_pos = self.program_offset + offset_val
            plan_vec_ref = _read_u32(self.buf, plan_vec_pos)
            plan_vec_data_pos = plan_vec_pos + plan_vec_ref
            
            plan_len = _read_u32(self.buf, plan_vec_data_pos)
            if plan_len == 0:
                return False
                
            plan_table_ref = _read_u32(self.buf, plan_vec_data_pos + 4)
            plan_table_pos = plan_vec_data_pos + 4 + plan_table_ref
            
            # Read ExecutionPlan vtable size
            plan_vtable_ref = _read_i32(self.buf, plan_table_pos)
            plan_vtable_pos = plan_table_pos - plan_vtable_ref
            plan_vtable_size = struct.unpack_from("<H", self.buf, plan_vtable_pos)[0]
            num_slots = (plan_vtable_size - 4) // 2
            
            return num_slots >= 9
        except Exception:
            return False

    # ---- public API --------------------------------------------------------

    def _detect_plan_field_indices(self, plan_offset: int) -> dict:
        if self.is_newer_schema:
            return {
                "name": 0,
                "values": 2,
                "inputs": 3,
                "outputs": 4,
                "chains": 5,
                "operators": 6,
                "delegates": 7,
                "non_const_buffer_sizes": 8,
            }
        else:
            return {
                "name": 0,
                "values": 1,
                "inputs": 2,
                "outputs": 3,
                "chains": 4,
                "operators": 5,
                "delegates": 6,
                "non_const_buffer_sizes": 7,
            }

    def _detect_tensor_field_indices(self, tensor_offset: int) -> dict:
        if self.is_newer_schema:
            return {
                "scalar_type": 0,
                "sizes": 2,
                "dim_order": 3,
                "requires_grad": 4,
                "data_buffer_idx": 5,
            }
        else:
            return {
                "scalar_type": 0,
                "sizes": 2,
                "dim_order": 3,
                "requires_grad": 4,
                "data_buffer_idx": 6,
            }

    def parse(self) -> dict:
        prog_offset = self.program_offset
        # Program fields (field IDs map to FlatBuffer vtable slots):
        # 0: version (uint32)
        # 1: execution_plan (vector of ExecutionPlan)
        # 2: constant_buffer (vector of Buffer)
        # 3: backend_delegate_data
        # 4: segments
        version = self._get_scalar_u32(prog_offset, 0) or 0
        subgraphs = self._parse_execution_plans(prog_offset)

        return {
            "schemaVersion": "1.0",
            "model": {
                "name": "model",
                "format": "ExecuTorch",
                "executorchVersion": version,
            },
            "subgraphs": subgraphs,
        }

    # ---- scalar helpers ----------------------------------------------------

    def _get_field_offset(self, table_offset: int, field_id: int) -> Optional[int]:
        return _vtable_field(self.buf, table_offset, field_id)

    def _get_scalar_u32(self, table_offset: int, field_id: int) -> Optional[int]:
        fo = self._get_field_offset(table_offset, field_id)
        return _read_u32(self.buf, fo) if fo is not None else None

    def _get_scalar_i32(self, table_offset: int, field_id: int) -> Optional[int]:
        fo = self._get_field_offset(table_offset, field_id)
        return _read_i32(self.buf, fo) if fo is not None else None

    def _get_scalar_i8(self, table_offset: int, field_id: int) -> Optional[int]:
        fo = self._get_field_offset(table_offset, field_id)
        return _read_i8(self.buf, fo) if fo is not None else None

    def _get_scalar_u8(self, table_offset: int, field_id: int) -> Optional[int]:
        fo = self._get_field_offset(table_offset, field_id)
        return _read_u8(self.buf, fo) if fo is not None else None

    def _get_scalar_bool(self, table_offset: int, field_id: int) -> Optional[bool]:
        fo = self._get_field_offset(table_offset, field_id)
        return _read_bool(self.buf, fo) if fo is not None else None

    def _get_scalar_i64(self, table_offset: int, field_id: int) -> Optional[int]:
        fo = self._get_field_offset(table_offset, field_id)
        return _read_i64(self.buf, fo) if fo is not None else None

    def _get_string(self, table_offset: int, field_id: int) -> Optional[str]:
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return None
        ref = _read_u32(self.buf, fo)
        return _read_string(self.buf, fo + ref)

    def _get_vector_of_offsets(self, table_offset: int, field_id: int) -> list[int]:
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return []
        ref = _read_u32(self.buf, fo)
        return _read_vector_of_offsets(self.buf, fo + ref)

    def _get_vector_of_i32(self, table_offset: int, field_id: int) -> list[int]:
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return []
        ref = _read_u32(self.buf, fo)
        return _read_vector_of_i32(self.buf, fo + ref)

    def _get_vector_of_u8(self, table_offset: int, field_id: int) -> list[int]:
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return []
        ref = _read_u32(self.buf, fo)
        return _read_vector_of_u8(self.buf, fo + ref)

    # ---- ExecutionPlan parsing ---------------------------------------------

    def _parse_execution_plans(self, prog_offset: int) -> list[dict]:
        plan_offsets = self._get_vector_of_offsets(prog_offset, 1)
        result = []
        for idx, plan_offset in enumerate(plan_offsets):
            result.append(self._parse_execution_plan(idx, plan_offset))
        return result

    def _parse_execution_plan(self, idx: int, plan_offset: int) -> dict:
        plan_map = self._detect_plan_field_indices(plan_offset)
        
        # Configure EValue val type mapping dynamically based on schema version
        if self.is_newer_schema:
            # Newer version (matching KernelTypes)
            self.evalue_val_type = {
                0: "None",
                1: "Null",
                2: "Int",
                3: "Bool",
                4: "Double",
                5: "Tensor",
                6: "String",
                7: "IntList",
                8: "DoubleList",
                9: "BoolList",
                10: "TensorList",
                11: "OptionalTensorList",
            }
        else:
            # Older version
            self.evalue_val_type = {
                0: "None",
                1: "Tensor",
                2: "String",
                3: "Double",
                4: "Int",
                5: "Bool",
                6: "BoolList",
                7: "DoubleList",
                8: "IntList",
                9: "TensorList",
                10: "RawList",
                11: "OptionalTensorList",
            }

        name = self._get_string(plan_offset, plan_map["name"]) or f"subgraph_{idx}"
        evalues_raw = self._parse_evalues(plan_offset, plan_map["values"])
        inputs_idx = self._get_vector_of_i32(plan_offset, plan_map["inputs"])
        outputs_idx = self._get_vector_of_i32(plan_offset, plan_map["outputs"])
        operators = self._parse_operators(plan_offset, plan_map["operators"])
        chains = self._parse_chains(plan_offset, plan_map["chains"])

        # Build tensors: only EValues whose type == Tensor
        tensor_evalues = {
            i: ev for i, ev in enumerate(evalues_raw)
            if ev.get("val_type") == "Tensor"
        }

        # Assign stable IDs
        evalue_id_map = {i: f"val-{idx}-{i}" for i in range(len(evalues_raw))}

        # Flatten all kernel-call instructions across chains to build ops
        all_instructions = []
        for chain_idx, chain in enumerate(chains):
            for instr in chain.get("instructions", []):
                if instr.get("type") in ("KernelCall", "DelegateCall"):
                    all_instructions.append({
                        **instr,
                        "chain_idx": chain_idx,
                    })

        # Build producer/consumer maps using sequential data-flow heuristic:
        # An EValue index that hasn't been "produced" yet and appears in an
        # instruction's args is treated as an output of that instruction (i.e.
        # the instruction produces it).  Already-produced indices are inputs.
        produced: set[int] = set()
        # Mark inputs and constant tensors as pre-produced
        for i in inputs_idx:
            produced.add(i)
        for i, ev in enumerate(evalues_raw):
            if ev.get("val_type") == "Tensor" and ev.get("is_constant"):
                produced.add(i)
            if ev.get("val_type") not in ("Tensor", "None"):
                # scalars (Int, Double, Bool …) are always "pre-produced"
                produced.add(i)

        producer_map: dict[int, str] = {}   # evalue_idx → op_id
        consumer_map: dict[int, list[str]] = {}  # evalue_idx → [op_id, …]

        operations: list[dict] = []
        for instr_idx, instr in enumerate(all_instructions):
            op_idx = instr.get("op_index", 0)
            op_info = operators[op_idx] if op_idx < len(operators) else {}
            op_name_full = op_info.get("name", f"op_{op_idx}")
            overload = op_info.get("overload", "")
            op_id = f"op-{idx}-{instr_idx}"
            op_type = op_name_full.split("::")[-1] if "::" in op_name_full else op_name_full

            args = instr.get("args", [])
            op_inputs = []
            op_outputs = []

            for arg_i in args:
                if arg_i < 0 or arg_i >= len(evalues_raw):
                    continue
                ev = evalues_raw[arg_i]
                if ev.get("val_type") not in ("Tensor", "TensorList", "OptionalTensorList"):
                    continue
                eid = evalue_id_map[arg_i]
                if arg_i in produced:
                    # This is an input to the current op
                    op_inputs.append(eid)
                    consumer_map.setdefault(arg_i, []).append(op_id)
                else:
                    # First appearance → treat as output of this op
                    op_outputs.append(eid)
                    producer_map[arg_i] = op_id
                    produced.add(arg_i)

            display_name = op_name_full.replace("aten::", "").replace("::", ".")
            if overload:
                display_name = f"{display_name}.{overload}"

            operations.append({
                "id": op_id,
                "index": instr_idx,
                "name": f"{display_name}_{instr_idx}",
                "type": op_type.upper(),
                "inputs": op_inputs,
                "outputs": op_outputs,
                "options": {
                    "op_name": op_name_full,
                    "overload": overload,
                    "instr_type": instr.get("type", "KernelCall"),
                },
            })

        # Build tensor nodes
        tensors: list[dict] = []
        for evalue_idx, ev in enumerate(evalues_raw):
            if ev.get("val_type") != "Tensor":
                continue
            tid = evalue_id_map[evalue_idx]
            tensors.append({
                "id": tid,
                "index": evalue_idx,
                "name": ev.get("name", f"val_{evalue_idx}"),
                "shape": ev.get("sizes", []),
                "dtype": ev.get("dtype", "FLOAT32"),
                "isConstant": ev.get("is_constant", False),
                "bufferIndex": ev.get("data_buffer_idx", 0),
                "isVariable": False,
                "producer": producer_map.get(evalue_idx),
                "consumers": consumer_map.get(evalue_idx, []),
                "quantization": {"scale": [], "zeroPoint": [], "quantizedDimension": None},
            })

        return {
            "id": f"subgraph-{idx}",
            "name": name,
            "inputs": [evalue_id_map[i] for i in inputs_idx if i in evalue_id_map],
            "outputs": [evalue_id_map[i] for i in outputs_idx if i in evalue_id_map],
            "operations": operations,
            "tensors": tensors,
        }

    # ---- Operators --------------------------------------------------------

    def _parse_operators(self, plan_offset: int, field_id: int = 5) -> list[dict]:
        """
        Operator fields:
          0: name (string)
          1: overload (string)
        """
        op_offsets = self._get_vector_of_offsets(plan_offset, field_id)
        result = []
        for op_off in op_offsets:
            name = self._get_string(op_off, 0) or "unknown"
            overload = self._get_string(op_off, 1) or ""
            result.append({"name": name, "overload": overload})
        return result

    # ---- Chains and Instructions ------------------------------------------

    def _parse_chains(self, plan_offset: int, field_id: int = 4) -> list[dict]:
        """
        Chain fields:
          0: inputs ([int])
          1: outputs ([int])
          2: instructions ([Instruction])
        """
        chain_offsets = self._get_vector_of_offsets(plan_offset, field_id)
        result = []
        for chain_off in chain_offsets:
            inputs = self._get_vector_of_i32(chain_off, 0)
            outputs = self._get_vector_of_i32(chain_off, 1)
            instructions = self._parse_instructions(chain_off)
            result.append({
                "inputs": inputs,
                "outputs": outputs,
                "instructions": instructions,
            })
        return result

    def _parse_instructions(self, chain_offset: int) -> list[dict]:
        """
        Instruction fields:
          0: instr_args type (ubyte union tag)
          1: instr_args data (union value, relative offset)
        """
        instr_offsets = self._get_vector_of_offsets(chain_offset, 2)
        result = []
        for instr_off in instr_offsets:
            args_type_fo = self._get_field_offset(instr_off, 0)
            args_fo = self._get_field_offset(instr_off, 1)
            if args_type_fo is None or args_fo is None:
                continue
            args_type_tag = _read_u8(self.buf, args_type_fo)
            instr_type = INSTR_ARGS_TYPE.get(args_type_tag, f"Unknown_{args_type_tag}")

            # Follow the union reference to the actual args table
            try:
                ref = _read_u32(self.buf, args_fo)
                args_table_offset = args_fo + ref
            except Exception:
                result.append({"type": instr_type, "args": []})
                continue

            parsed: dict = {"type": instr_type}

            if instr_type == "KernelCall":
                # KernelCall: field 0 = op_index (int32), field 1 = args ([int32])
                op_index = self._get_scalar_i32(args_table_offset, 0) or 0
                args_list = self._get_vector_of_i32(args_table_offset, 1)
                parsed["op_index"] = op_index
                parsed["args"] = args_list

            elif instr_type == "DelegateCall":
                # DelegateCall: field 0 = delegate_index (int32), field 1 = args ([int32])
                delegate_index = self._get_scalar_i32(args_table_offset, 0) or 0
                args_list = self._get_vector_of_i32(args_table_offset, 1)
                parsed["op_index"] = 0
                parsed["delegate_index"] = delegate_index
                parsed["args"] = args_list

            elif instr_type in ("MoveOrCopy",):
                # MoveOrCopy: field 0 = move_from (int32), field 1 = move_to (int32)
                move_from = self._get_scalar_i32(args_table_offset, 0)
                move_to = self._get_scalar_i32(args_table_offset, 1)
                parsed["args"] = [a for a in [move_from, move_to] if a is not None]

            else:
                parsed["args"] = []

            result.append(parsed)
        return result

    # ---- EValues ----------------------------------------------------------

    def _parse_evalues(self, plan_offset: int, values_field_id: int = 1) -> list[dict]:
        """
        EValue fields:
          0: val type (ubyte union tag)
          1: val data (union)
        """
        ev_offsets = self._get_vector_of_offsets(plan_offset, values_field_id)
        result = []
        for ev_idx, ev_off in enumerate(ev_offsets):
            val_type_fo = self._get_field_offset(ev_off, 0)
            val_fo = self._get_field_offset(ev_off, 1)

            if val_type_fo is None:
                result.append({"val_type": "None", "name": f"val_{ev_idx}"})
                continue

            val_type_tag = _read_u8(self.buf, val_type_fo)
            val_type = getattr(self, "evalue_val_type", EVALUE_VAL_TYPE).get(val_type_tag, f"Unknown_{val_type_tag}")

            ev_data: dict = {"val_type": val_type, "name": f"val_{ev_idx}"}

            if val_type == "Tensor" and val_fo is not None:
                try:
                    ref = _read_u32(self.buf, val_fo)
                    tensor_offset = val_fo + ref
                    ev_data.update(self._parse_tensor(tensor_offset, ev_idx))
                except Exception:
                    pass

            result.append(ev_data)
        return result

    def _parse_tensor(self, tensor_offset: int, ev_idx: int) -> dict:
        tensor_map = self._detect_tensor_field_indices(tensor_offset)
        scalar_type = self._get_scalar_i8(tensor_offset, tensor_map["scalar_type"])
        dtype = SCALAR_TYPE_MAP.get(scalar_type or 6, "FLOAT32")
        sizes = self._get_vector_of_i32(tensor_offset, tensor_map["sizes"])
        dim_order = self._get_vector_of_u8(tensor_offset, tensor_map["dim_order"])
        requires_grad = self._get_scalar_bool(tensor_offset, tensor_map["requires_grad"])
        data_buffer_idx = self._get_scalar_i32(tensor_offset, tensor_map["data_buffer_idx"]) or 0
        is_constant = (data_buffer_idx != 0)

        return {
            "dtype": dtype,
            "sizes": sizes,
            "dim_order": dim_order,
            "requires_grad": requires_grad or False,
            "data_buffer_idx": data_buffer_idx,
            "is_constant": is_constant,
        }


# ---------------------------------------------------------------------------
# PyTorch .pt file handler (optional - requires torch)
# ---------------------------------------------------------------------------

def _convert_pt_with_torch(pt_path: str, model_name: str) -> dict:
    """
    Load a .pt file with torch and extract graph information.
    Falls back gracefully if torch is not available.
    """
    try:
        import torch
    except ImportError:
        raise RuntimeError(
            "torch is not installed. Install it with: pip install torch\n"
            "Alternatively, use torch.export + ExecuTorch to produce a .pte file."
        )

    print("  Loading with torch…")
    try:
        model = torch.jit.load(pt_path, map_location="cpu")
        return _extract_torchscript_graph(model, model_name)
    except Exception as e_jit:
        print(f"  TorchScript load failed ({e_jit}), trying torch.load…")

    try:
        obj = torch.load(pt_path, map_location="cpu", weights_only=False)
        return _extract_state_dict_graph(obj, model_name)
    except Exception as e_load:
        raise RuntimeError(f"Could not load .pt file: {e_load}") from e_load


def _extract_torchscript_graph(model, model_name: str) -> dict:
    """Extract graph from TorchScript model."""
    import torch

    graph = model.graph
    torch._C._jit_pass_inline(graph)

    operations = []
    tensors = []
    tensor_id_map: dict = {}
    tensor_idx = 0

    def value_id(v) -> str:
        nonlocal tensor_idx
        vid = str(v.unique())
        if vid not in tensor_id_map:
            tensor_id_map[vid] = f"tensor-{tensor_idx}"
            tensor_idx += 1
            vtype = v.type()
            shape = []
            dtype = "FLOAT32"
            try:
                if hasattr(vtype, "sizes") and vtype.sizes():
                    shape = list(vtype.sizes())
                if hasattr(vtype, "scalarType") and vtype.scalarType():
                    dtype = str(vtype.scalarType()).upper()
            except Exception:
                pass
            tensors.append({
                "id": tensor_id_map[vid],
                "index": tensor_idx - 1,
                "name": v.debugName() or f"val_{vid}",
                "shape": shape,
                "dtype": dtype,
                "isConstant": False,
                "bufferIndex": 0,
                "isVariable": False,
                "producer": None,
                "consumers": [],
                "quantization": {"scale": [], "zeroPoint": [], "quantizedDimension": None},
            })
        return tensor_id_map[vid]

    producer_map: dict[str, str] = {}
    consumer_map: dict[str, list[str]] = {}

    graph_inputs = list(graph.inputs())
    graph_outputs = list(graph.outputs())
    input_ids = [value_id(v) for v in graph_inputs[1:]]  # skip self
    output_ids = [value_id(v) for v in graph_outputs]

    for op_idx, node in enumerate(graph.nodes()):
        kind = node.kind()
        if kind in ("prim::Return", "prim::Constant"):
            continue

        op_type = kind.split("::")[-1].upper()
        op_id = f"op-0-{op_idx}"

        in_ids = [value_id(v) for v in node.inputs()]
        out_ids = [value_id(v) for v in node.outputs()]

        for tid in in_ids:
            consumer_map.setdefault(tid, []).append(op_id)
        for tid in out_ids:
            producer_map[tid] = op_id

        operations.append({
            "id": op_id,
            "index": op_idx,
            "name": f"{kind.replace('::', '.')}_{op_idx}",
            "type": op_type,
            "inputs": in_ids,
            "outputs": out_ids,
            "options": {"kind": kind},
        })

    # Fix producer/consumer on tensors
    for t in tensors:
        t["producer"] = producer_map.get(t["id"])
        t["consumers"] = consumer_map.get(t["id"], [])

    return {
        "schemaVersion": "1.0",
        "model": {"name": model_name, "format": "TorchScript"},
        "subgraphs": [{
            "id": "subgraph-0",
            "name": "main",
            "inputs": input_ids,
            "outputs": output_ids,
            "operations": operations,
            "tensors": tensors,
        }],
    }


def _extract_state_dict_graph(obj, model_name: str) -> dict:
    """Fallback: summarise state-dict checkpoint as a parameter graph."""
    import torch

    tensors = []
    operations = []

    if isinstance(obj, dict):
        state = obj
    elif hasattr(obj, "state_dict"):
        state = obj.state_dict()
    else:
        raise RuntimeError("Loaded object has no state_dict; cannot build graph.")

    for idx, (key, val) in enumerate(state.items()):
        if not isinstance(val, torch.Tensor):
            continue
        tid = f"tensor-{idx}"
        tensors.append({
            "id": tid,
            "index": idx,
            "name": key,
            "shape": list(val.shape),
            "dtype": str(val.dtype).replace("torch.", "").upper(),
            "isConstant": True,
            "bufferIndex": idx + 1,
            "isVariable": False,
            "producer": None,
            "consumers": [],
            "quantization": {"scale": [], "zeroPoint": [], "quantizedDimension": None},
        })

    return {
        "schemaVersion": "1.0",
        "model": {"name": model_name, "format": "PyTorch-Checkpoint"},
        "subgraphs": [{
            "id": "subgraph-0",
            "name": "state_dict",
            "inputs": [],
            "outputs": [],
            "operations": operations,
            "tensors": tensors,
        }],
    }


# ---------------------------------------------------------------------------
# Main convert function
# ---------------------------------------------------------------------------

def convert(input_path: str, output_path: str) -> None:
    p = Path(input_path)
    suffix = p.suffix.lower()
    model_name = p.stem

    print(f"Reading: {input_path}")
    print(f"  File size: {p.stat().st_size:,} bytes")

    if suffix == ".pte":
        with open(input_path, "rb") as f:
            buf = f.read()

        # Quick sanity checks
        fb_start = _find_flatbuffer_start(buf)
        identifier = buf[fb_start + 4: fb_start + 8]
        if identifier not in (ET_FB_IDENTIFIER, b"\x00\x00\x00\x00"):
            print(f"  Warning: FlatBuffer identifier is {identifier!r}, expected {ET_FB_IDENTIFIER!r}")
        else:
            print(f"  FlatBuffer identifier: {identifier!r} ✓")
        print(f"  FlatBuffer start offset: {fb_start}")

        parser = ExecuTorchParser(buf)
        graph_json = parser.parse()

    elif suffix == ".pt":
        graph_json = _convert_pt_with_torch(input_path, model_name)

    else:
        raise ValueError(f"Unsupported file extension: {suffix}. Use .pte or .pt")

    # Set model name from filename
    if graph_json["model"].get("name") in ("model", "", None):
        graph_json["model"]["name"] = model_name

    # Print summary
    for sg in graph_json["subgraphs"]:
        print(f"  Subgraph '{sg['name']}': "
              f"{len(sg['operations'])} ops, {len(sg['tensors'])} tensors")

    print(f"Writing: {output_path}")
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(graph_json, f, indent=2, ensure_ascii=False)
    print(f"  Done. Output size: {Path(output_path).stat().st_size:,} bytes")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(
        description="Convert ExecuTorch (.pte) or PyTorch (.pt) model to Compiler Viewer graph.json"
    )
    parser.add_argument("input", help="Input .pte or .pt file path")
    parser.add_argument("output", help="Output graph.json file path")
    args = parser.parse_args()

    try:
        convert(args.input, args.output)
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
