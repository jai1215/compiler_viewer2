#!/usr/bin/env python3
"""
TFLite → graph.json converter for Compiler Viewer.

This is a development/validation tool only.
It is NOT part of the production Compiler Viewer service.

Usage:
    python tflite_to_json.py <input.tflite> <output.json>

Requirements:
    pip install flatbuffers numpy
"""

import sys
import json
import struct
import argparse
from pathlib import Path
from typing import Optional


# -------------------------------------------------------------------
# TFLite FlatBuffer parser (pure Python, no flatbuffers package needed)
# We directly parse the binary format using the TFLite schema offsets.
# -------------------------------------------------------------------

# TFLite builtin operator codes (partial, covers common ops)
BUILTIN_OP_CODES = {
    0: "ADD",
    1: "AVERAGE_POOL_2D",
    2: "CONCATENATION",
    3: "CONV_2D",
    4: "DEPTHWISE_CONV_2D",
    5: "DEPTH_TO_SPACE",
    6: "DEQUANTIZE",
    7: "EMBEDDING_LOOKUP",
    8: "FLOOR",
    9: "FULLY_CONNECTED",
    10: "HASHTABLE_LOOKUP",
    11: "L2_NORMALIZATION",
    12: "L2_POOL_2D",
    13: "LOCAL_RESPONSE_NORMALIZATION",
    14: "LOGISTIC",
    15: "LSH_PROJECTION",
    16: "LSTM",
    17: "MAX_POOL_2D",
    18: "MUL",
    19: "RELU",
    20: "RELU_N1_TO_1",
    21: "RELU6",
    22: "RESHAPE",
    23: "RESIZE_BILINEAR",
    24: "RNN",
    25: "SOFTMAX",
    26: "SPACE_TO_DEPTH",
    27: "SVDF",
    28: "TANH",
    29: "CONCAT_EMBEDDINGS",
    30: "SKIP_GRAM",
    31: "CALL",
    32: "CUSTOM",
    33: "EMBEDDING_LOOKUP_SPARSE",
    34: "PAD",
    35: "UNIDIRECTIONAL_SEQUENCE_RNN",
    36: "GATHER",
    37: "BATCH_TO_SPACE_ND",
    38: "SPACE_TO_BATCH_ND",
    39: "TRANSPOSE",
    40: "MEAN",
    41: "SUB",
    42: "DIV",
    43: "SQUEEZE",
    44: "UNIDIRECTIONAL_SEQUENCE_LSTM",
    45: "STRIDED_SLICE",
    46: "BIDIRECTIONAL_SEQUENCE_RNN",
    47: "EXP",
    48: "TOPK_V2",
    49: "SPLIT",
    50: "LOG_SOFTMAX",
    51: "DELEGATE",
    52: "BIDIRECTIONAL_SEQUENCE_LSTM",
    53: "CAST",
    54: "PRELU",
    55: "MAXIMUM",
    56: "ARG_MAX",
    57: "MINIMUM",
    58: "LESS",
    59: "NEG",
    60: "PADV2",
    61: "GREATER",
    62: "GREATER_EQUAL",
    63: "LESS_EQUAL",
    64: "SELECT",
    65: "SLICE",
    66: "SIN",
    67: "TRANSPOSE_CONV",
    68: "SPARSE_TO_DENSE",
    69: "TILE",
    70: "EXPAND_DIMS",
    71: "EQUAL",
    72: "NOT_EQUAL",
    73: "LOG",
    74: "SUM",
    75: "SQRT",
    76: "RSQRT",
    77: "SHAPE",
    78: "POW",
    79: "ARG_MIN",
    80: "FAKE_QUANT",
    81: "REDUCE_PROD",
    82: "REDUCE_MAX",
    83: "PACK",
    84: "LOGICAL_OR",
    85: "ONE_HOT",
    86: "LOGICAL_AND",
    87: "LOGICAL_NOT",
    88: "UNPACK",
    89: "REDUCE_MIN",
    90: "FLOOR_DIV",
    91: "REDUCE_ANY",
    92: "SQUARE",
    93: "ZEROS_LIKE",
    94: "FILL",
    95: "FLOOR_MOD",
    96: "RANGE",
    97: "RESIZE_NEAREST_NEIGHBOR",
    98: "LEAKY_RELU",
    99: "SQUARED_DIFFERENCE",
    100: "MIRROR_PAD",
    101: "ABS",
    102: "SPLIT_V",
    103: "UNIQUE",
    104: "CEIL",
    105: "REVERSE_V2",
    106: "ADD_N",
    107: "GATHER_ND",
    108: "COS",
    109: "WHERE",
    110: "RANK",
    111: "ELU",
    112: "REVERSE_SEQUENCE",
    113: "MATRIX_DIAG",
    114: "QUANTIZE",
    115: "MATRIX_SET_DIAG",
    116: "ROUND",
    117: "HARD_SWISH",
    118: "IF",
    119: "WHILE",
    120: "NON_MAX_SUPPRESSION_V4",
    121: "NON_MAX_SUPPRESSION_V5",
    122: "SCATTER_ND",
    123: "SELECT_V2",
    124: "DENSIFY",
    125: "SEGMENT_SUM",
    126: "BATCH_MATMUL",
    127: "PLACEHOLDER_FOR_GREATER_OP_CODES",
    128: "CUMSUM",
    129: "CALL_ONCE",
    130: "BROADCAST_TO",
    131: "RFFT2D",
    132: "CONV_3D",
    133: "IMAG",
    134: "REAL",
    135: "COMPLEX_ABS",
    136: "HASHTABLE",
    137: "HASHTABLE_FIND",
    138: "HASHTABLE_IMPORT",
    139: "HASHTABLE_SIZE",
    140: "REDUCE_ALL",
    141: "CONV_3D_TRANSPOSE",
    142: "VAR_HANDLE",
    143: "READ_VARIABLE",
    144: "ASSIGN_VARIABLE",
    145: "BROADCAST_ARGS",
    146: "RANDOM_STANDARD_NORMAL",
    147: "BUCKETIZE",
    148: "RANDOM_UNIFORM",
    149: "MULTINOMIAL",
    150: "GELU",
    151: "DYNAMIC_UPDATE_SLICE",
    152: "RELU_0_TO_1",
    153: "UNSORTED_SEGMENT_PROD",
    154: "UNSORTED_SEGMENT_MAX",
    155: "UNSORTED_SEGMENT_SUM",
    156: "ATAN2",
    157: "UNSORTED_SEGMENT_MIN",
    158: "SIGN",
    159: "BITCAST",
    160: "BITWISE_XOR",
    161: "RIGHT_SHIFT",
    162: "STABLEHLO_SCATTER",
    163: "STABLEHLO_RNG_BIT_GENERATOR",
    164: "STABLEHLO_GATHER",
    165: "STABLEHLO_ADD",
    166: "STABLEHLO_MULTIPLY",
    167: "STABLEHLO_MAXIMUM",
    168: "STABLEHLO_MINIMUM",
    169: "DILATE",
    170: "STABLEHLO_PAD",
    171: "STABLEHLO_COMPOSITE",
}

DTYPE_MAP = {
    0: "UNKNOWN",
    1: "FLOAT32",
    2: "FLOAT16",
    3: "INT32",
    4: "UINT8",
    5: "INT64",
    6: "STRING",
    7: "BOOL",
    8: "INT16",
    9: "COMPLEX64",
    10: "INT8",
    11: "FLOAT64",
    12: "COMPLEX128",
    13: "UINT64",
    14: "RESOURCE",
    15: "VARIANT",
    16: "UINT32",
    17: "UINT16",
    18: "INT4",
    19: "BFLOAT16",
}

ACTIVATION_MAP = {
    0: "NONE",
    1: "RELU",
    2: "RELU_N1_TO_1",
    3: "RELU6",
    4: "TANH",
    5: "SIGN_BIT",
}

PADDING_MAP = {
    0: "SAME",
    1: "VALID",
}


# ------------------------------------------------------------------
# FlatBuffer reading helpers
# ------------------------------------------------------------------

def _read_u32(buf, offset):
    return struct.unpack_from("<I", buf, offset)[0]

def _read_i32(buf, offset):
    return struct.unpack_from("<i", buf, offset)[0]

def _read_u64(buf, offset):
    return struct.unpack_from("<Q", buf, offset)[0]

def _read_i8(buf, offset):
    return struct.unpack_from("<b", buf, offset)[0]

def _read_u8(buf, offset):
    return struct.unpack_from("<B", buf, offset)[0]

def _read_bool(buf, offset):
    return struct.unpack_from("<B", buf, offset)[0] != 0

def _follow_ref(buf, offset):
    """Follow a FlatBuffer reference (offset is relative to current position)."""
    ref = _read_u32(buf, offset)
    return offset + ref

def _read_string(buf, offset):
    """Read a FlatBuffer string (4-byte length + bytes)."""
    length = _read_u32(buf, offset)
    try:
        return buf[offset + 4: offset + 4 + length].decode("utf-8", errors="replace")
    except Exception:
        return ""

def _read_vector_of_offsets(buf, offset):
    """Read a vector of relative offsets, return list of absolute positions."""
    length = _read_u32(buf, offset)
    result = []
    for i in range(length):
        elem_offset = offset + 4 + i * 4
        ref = _read_u32(buf, elem_offset)
        result.append(elem_offset + ref)
    return result

def _read_vector_of_i32(buf, offset):
    """Read a vector of int32 values."""
    length = _read_u32(buf, offset)
    result = []
    for i in range(length):
        result.append(_read_i32(buf, offset + 4 + i * 4))
    return result

def _read_vector_of_u8(buf, offset):
    """Read a vector of uint8 values."""
    length = _read_u32(buf, offset)
    return list(buf[offset + 4: offset + 4 + length])

def _vtable_field(buf, table_offset, field_id):
    """Get absolute offset of a field in a FlatBuffer table, or None if absent."""
    vtable_ref = _read_i32(buf, table_offset)
    vtable_offset = table_offset - vtable_ref
    vtable_size = _read_u32(buf, vtable_offset)  # actually u16 but treat as u32 for reading
    vtable_size = struct.unpack_from("<H", buf, vtable_offset)[0]
    # field slot index
    slot = 4 + field_id * 2
    if slot + 2 > vtable_size:
        return None
    field_off = struct.unpack_from("<H", buf, vtable_offset + slot)[0]
    if field_off == 0:
        return None
    return table_offset + field_off


# ------------------------------------------------------------------
# TFLite model parser
# ------------------------------------------------------------------

class TFLiteParser:
    def __init__(self, buf: bytes):
        self.buf = buf
        # FlatBuffer root: first 4 bytes = offset to root table
        root_ref = _read_u32(buf, 0)
        self.model_offset = root_ref  # root is Model table

    def parse(self) -> dict:
        buf = self.buf
        mo = self.model_offset

        # Model fields:
        # field 0 (id=0): version (u32)
        # field 1 (id=1): operator_codes (vector of OperatorCode)
        # field 2 (id=2): subgraphs (vector of SubGraph)
        # field 3 (id=3): description (string)
        # field 4 (id=4): buffers (vector of Buffer)
        # field 5 (id=5): metadata_buffer (vector of int32)
        # field 6 (id=6): metadata (vector of Metadata)

        version = self._get_scalar_u32(mo, 0) or 0
        op_codes = self._parse_op_codes(mo)
        subgraphs = self._parse_subgraphs(mo, op_codes)
        description = self._get_string(mo, 3) or ""

        return {
            "schemaVersion": "1.0",
            "model": {
                "name": description or "model",
                "format": "TFLite",
                "flatbufferVersion": version,
            },
            "subgraphs": subgraphs,
        }

    def _get_field_offset(self, table_offset, field_id):
        return _vtable_field(self.buf, table_offset, field_id)

    def _get_scalar_u32(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return None
        return _read_u32(self.buf, fo)

    def _get_scalar_i32(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return None
        return _read_i32(self.buf, fo)

    def _get_scalar_i8(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return None
        return _read_i8(self.buf, fo)

    def _get_scalar_bool(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return None
        return _read_bool(self.buf, fo)

    def _get_string(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return None
        ref = _read_u32(self.buf, fo)
        str_offset = fo + ref
        return _read_string(self.buf, str_offset)

    def _get_vector_of_offsets(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return []
        ref = _read_u32(self.buf, fo)
        vec_offset = fo + ref
        return _read_vector_of_offsets(self.buf, vec_offset)

    def _get_vector_of_i32(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return []
        ref = _read_u32(self.buf, fo)
        vec_offset = fo + ref
        return _read_vector_of_i32(self.buf, vec_offset)

    def _parse_op_codes(self, model_offset):
        """Parse operator codes table."""
        op_code_offsets = self._get_vector_of_offsets(model_offset, 1)
        op_codes = []
        for oc_offset in op_code_offsets:
            # OperatorCode fields:
            # field 0: builtin_code (i8, deprecated - only 127 values)
            # field 1: custom_code (string)
            # field 2: version (i32)
            # field 3: deprecated_builtin_code (i32)  <- in newer schema this is field 4
            # Actually in TFLite schema:
            # field 0: builtin_code (int8)
            # field 1: custom_code (string)
            # field 2: version (int32)
            # field 3: (unused)
            # field 4: deprecated_builtin_code (int32) -- for codes >= 127

            builtin_code_i8 = self._get_scalar_i8(oc_offset, 0)
            custom_code = self._get_string(oc_offset, 1)

            # For newer TFLite models, if builtin_code == 127 (PLACEHOLDER_FOR_GREATER_OP_CODES),
            # the actual code is in field 4
            actual_builtin_code = builtin_code_i8 if builtin_code_i8 is not None else 0
            if actual_builtin_code == 127 or actual_builtin_code < 0:
                # Try field 4 for extended code
                ext_code = self._get_scalar_i32(oc_offset, 4)
                if ext_code is not None:
                    actual_builtin_code = ext_code

            if custom_code:
                op_codes.append(f"CUSTOM:{custom_code}")
            else:
                op_codes.append(BUILTIN_OP_CODES.get(actual_builtin_code, f"OP_{actual_builtin_code}"))
        return op_codes

    def _parse_subgraphs(self, model_offset, op_codes):
        sg_offsets = self._get_vector_of_offsets(model_offset, 2)
        result = []
        for sg_idx, sg_offset in enumerate(sg_offsets):
            # SubGraph fields:
            # field 0: tensors (vector of Tensor)
            # field 1: inputs (vector of int32)
            # field 2: outputs (vector of int32)
            # field 3: operators (vector of Operator)
            # field 4: name (string)

            tensors_raw = self._parse_tensors(sg_offset)
            inputs_idx = self._get_vector_of_i32(sg_offset, 1)
            outputs_idx = self._get_vector_of_i32(sg_offset, 2)
            operators_raw = self._parse_operators(sg_offset, op_codes)
            sg_name = self._get_string(sg_offset, 4) or f"subgraph_{sg_idx}"

            # Map tensor index → id
            tensor_id_map = {i: f"tensor-{i}" for i in range(len(tensors_raw))}

            # Build producer/consumer maps from operators
            producer_map: dict[int, str] = {}
            consumer_map: dict[int, list[str]] = {}
            for op in operators_raw:
                op_id = op["id"]
                for inp in op["inputs_raw"]:
                    if inp >= 0:
                        consumer_map.setdefault(inp, []).append(op_id)
                for out in op["outputs_raw"]:
                    if out >= 0:
                        producer_map[out] = op_id

            # Finalize tensors
            tensors = []
            for i, t in enumerate(tensors_raw):
                tid = f"tensor-{i}"
                producer = producer_map.get(i, None)
                consumers = consumer_map.get(i, [])
                t["id"] = tid
                t["index"] = i
                t["producer"] = producer
                t["consumers"] = consumers
                tensors.append(t)

            # Finalize operators
            operations = []
            for op in operators_raw:
                operations.append({
                    "id": op["id"],
                    "index": op["index"],
                    "name": op["name"],
                    "type": op["type"],
                    "inputs": [tensor_id_map[i] for i in op["inputs_raw"] if i >= 0],
                    "outputs": [tensor_id_map[i] for i in op["outputs_raw"] if i >= 0],
                    "options": op.get("options", {}),
                })

            result.append({
                "id": f"subgraph-{sg_idx}",
                "name": sg_name,
                "inputs": [tensor_id_map[i] for i in inputs_idx if i >= 0],
                "outputs": [tensor_id_map[i] for i in outputs_idx if i >= 0],
                "operations": operations,
                "tensors": tensors,
            })
        return result

    def _parse_tensors(self, sg_offset):
        tensor_offsets = self._get_vector_of_offsets(sg_offset, 0)
        tensors = []
        for t_offset in tensor_offsets:
            # Tensor fields:
            # field 0: name (string)
            # field 1: type (TensorType enum, i8)
            # field 2: buffer (uint32)
            # field 3: shape (vector of int32)
            # field 4: quantization (QuantizationParameters)
            # field 5: is_variable (bool)
            # field 6: sparsity (SparsityParameters)
            # field 7: shape_signature (vector of int32)

            name = self._get_string(t_offset, 3) or ""
            dtype_code = self._get_scalar_i8(t_offset, 1)
            dtype = DTYPE_MAP.get(dtype_code or 0, f"TYPE_{dtype_code}")
            buffer_idx = self._get_scalar_u32(t_offset, 2) or 0
            shape = self._get_vector_of_i32(t_offset, 0)
            is_variable = self._get_scalar_bool(t_offset, 5)
            quant = self._parse_quantization(t_offset)

            # A tensor is constant if its buffer index > 0 (buffer 0 is always empty)
            is_constant = (buffer_idx > 0)

            tensors.append({
                "name": name,
                "shape": shape,
                "dtype": dtype,
                "isConstant": is_constant,
                "bufferIndex": buffer_idx,
                "isVariable": is_variable or False,
                "quantization": quant,
            })
        return tensors

    def _parse_quantization(self, tensor_offset):
        fo = self._get_field_offset(tensor_offset, 4)
        if fo is None:
            return {"scale": [], "zeroPoint": [], "quantizedDimension": None}
        ref = _read_u32(self.buf, fo)
        q_offset = fo + ref

        # QuantizationParameters:
        # field 0: min (vector of float)
        # field 1: max (vector of float)
        # field 2: scale (vector of float)
        # field 3: zero_point (vector of int64)
        # field 4: details_type (QuantizationDetails, union - skip)
        # field 5: details (union data - skip)
        # field 6: quantized_dimension (int32)

        scale = self._get_vector_of_float(q_offset, 2)
        zero_point = self._get_vector_of_i64(q_offset, 3)
        qd_fo = self._get_field_offset(q_offset, 6)
        qd = _read_i32(self.buf, qd_fo) if qd_fo is not None else None

        return {"scale": scale, "zeroPoint": zero_point, "quantizedDimension": qd}

    def _get_vector_of_float(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return []
        ref = _read_u32(self.buf, fo)
        vec_offset = fo + ref
        length = _read_u32(self.buf, vec_offset)
        result = []
        for i in range(length):
            val = struct.unpack_from("<f", self.buf, vec_offset + 4 + i * 4)[0]
            result.append(round(val, 8))
        return result

    def _get_vector_of_i64(self, table_offset, field_id):
        fo = self._get_field_offset(table_offset, field_id)
        if fo is None:
            return []
        ref = _read_u32(self.buf, fo)
        vec_offset = fo + ref
        length = _read_u32(self.buf, vec_offset)
        result = []
        for i in range(length):
            val = struct.unpack_from("<q", self.buf, vec_offset + 4 + i * 8)[0]
            result.append(val)
        return result

    def _parse_operators(self, sg_offset, op_codes):
        op_offsets = self._get_vector_of_offsets(sg_offset, 3)
        operators = []
        for idx, op_offset in enumerate(op_offsets):
            # Operator fields:
            # field 0: opcode_index (uint32)
            # field 1: inputs (vector of int32)
            # field 2: outputs (vector of int32)
            # field 3: builtin_options (union data)
            # field 4: builtin_options_type (BuiltinOptions enum)
            # field 5: custom_options (vector of uint8)
            # field 6: custom_options_format (CustomOptionsFormat)
            # field 7: mutating_variable_inputs (vector of bool)
            # field 8: intermediates (vector of int32)

            opcode_idx = self._get_scalar_u32(op_offset, 0) or 0
            op_type = op_codes[opcode_idx] if opcode_idx < len(op_codes) else f"OP_{opcode_idx}"
            inputs_raw = self._get_vector_of_i32(op_offset, 1)
            outputs_raw = self._get_vector_of_i32(op_offset, 2)

            # Generate a name from type and index
            name = f"{op_type}_{idx}"

            # Parse options (simplified - extract common fields)
            options = self._parse_builtin_options(op_offset, op_type)

            operators.append({
                "id": f"op-{idx}",
                "index": idx,
                "name": name,
                "type": op_type,
                "inputs_raw": inputs_raw,
                "outputs_raw": outputs_raw,
                "options": options,
            })
        return operators

    def _parse_builtin_options(self, op_offset, op_type: str) -> dict:
        """Parse common builtin options. Returns a dict of options."""
        # field 3: builtin_options_type
        # field 4: builtin_options (inline union - the actual options table)
        opts_type_fo = self._get_field_offset(op_offset, 3)
        opts_fo = self._get_field_offset(op_offset, 4)

        if opts_type_fo is None or opts_fo is None:
            return {}

        opts_type = _read_u8(self.buf, opts_type_fo)
        if opts_type == 0:
            return {}

        try:
            ref = _read_u32(self.buf, opts_fo)
            opts_offset = opts_fo + ref
        except Exception:
            return {}

        opts = {}

        # We parse the most common options types based on op type
        if op_type in ("CONV_2D",):
            # Conv2DOptions: field 0=padding(i8), 1=strideW(i32), 2=strideH(i32),
            #                3=fusedActivation(i8), 4=dilationWFactor(i32), 5=dilationHFactor(i32)
            padding = self._get_scalar_i8(opts_offset, 0)
            stride_w = self._get_scalar_i32(opts_offset, 1)
            stride_h = self._get_scalar_i32(opts_offset, 2)
            fused = self._get_scalar_i8(opts_offset, 3)
            dil_w = self._get_scalar_i32(opts_offset, 4)
            dil_h = self._get_scalar_i32(opts_offset, 5)
            if padding is not None: opts["padding"] = PADDING_MAP.get(padding, f"PAD_{padding}")
            if stride_w is not None: opts["strideW"] = stride_w
            if stride_h is not None: opts["strideH"] = stride_h
            if fused is not None: opts["fusedActivation"] = ACTIVATION_MAP.get(fused, f"ACT_{fused}")
            if dil_w is not None: opts["dilationWFactor"] = dil_w
            if dil_h is not None: opts["dilationHFactor"] = dil_h

        elif op_type in ("DEPTHWISE_CONV_2D",):
            padding = self._get_scalar_i8(opts_offset, 0)
            stride_w = self._get_scalar_i32(opts_offset, 1)
            stride_h = self._get_scalar_i32(opts_offset, 2)
            depth_multiplier = self._get_scalar_i32(opts_offset, 3)
            fused = self._get_scalar_i8(opts_offset, 4)
            if padding is not None: opts["padding"] = PADDING_MAP.get(padding, f"PAD_{padding}")
            if stride_w is not None: opts["strideW"] = stride_w
            if stride_h is not None: opts["strideH"] = stride_h
            if depth_multiplier is not None: opts["depthMultiplier"] = depth_multiplier
            if fused is not None: opts["fusedActivation"] = ACTIVATION_MAP.get(fused, f"ACT_{fused}")

        elif op_type in ("AVERAGE_POOL_2D", "MAX_POOL_2D", "L2_POOL_2D"):
            # Pool2DOptions: 0=padding(i8), 1=strideW(i32), 2=strideH(i32),
            #                3=filterW(i32), 4=filterH(i32), 5=fusedActivation(i8)
            padding = self._get_scalar_i8(opts_offset, 0)
            stride_w = self._get_scalar_i32(opts_offset, 1)
            stride_h = self._get_scalar_i32(opts_offset, 2)
            filter_w = self._get_scalar_i32(opts_offset, 3)
            filter_h = self._get_scalar_i32(opts_offset, 4)
            fused = self._get_scalar_i8(opts_offset, 5)
            if padding is not None: opts["padding"] = PADDING_MAP.get(padding, f"PAD_{padding}")
            if stride_w is not None: opts["strideW"] = stride_w
            if stride_h is not None: opts["strideH"] = stride_h
            if filter_w is not None: opts["filterWidth"] = filter_w
            if filter_h is not None: opts["filterHeight"] = filter_h
            if fused is not None: opts["fusedActivation"] = ACTIVATION_MAP.get(fused, f"ACT_{fused}")

        elif op_type in ("FULLY_CONNECTED",):
            # FullyConnectedOptions: 0=fusedActivation(i8), 1=weightsFormat(i8),
            #                        2=keepNumDims(bool)
            fused = self._get_scalar_i8(opts_offset, 0)
            keep_dims = self._get_scalar_bool(opts_offset, 2)
            if fused is not None: opts["fusedActivation"] = ACTIVATION_MAP.get(fused, f"ACT_{fused}")
            if keep_dims is not None: opts["keepNumDims"] = keep_dims

        elif op_type in ("ADD", "SUB", "MUL", "DIV"):
            fused = self._get_scalar_i8(opts_offset, 0)
            if fused is not None: opts["fusedActivation"] = ACTIVATION_MAP.get(fused, f"ACT_{fused}")

        elif op_type == "SOFTMAX":
            beta_fo = self._get_field_offset(opts_offset, 0)
            if beta_fo is not None:
                beta = struct.unpack_from("<f", self.buf, beta_fo)[0]
                opts["beta"] = round(beta, 6)

        elif op_type == "RESHAPE":
            shape = self._get_vector_of_i32(opts_offset, 0)
            if shape: opts["newShape"] = shape

        elif op_type == "TRANSPOSE_CONV":
            padding = self._get_scalar_i8(opts_offset, 0)
            stride_w = self._get_scalar_i32(opts_offset, 1)
            stride_h = self._get_scalar_i32(opts_offset, 2)
            if padding is not None: opts["padding"] = PADDING_MAP.get(padding, f"PAD_{padding}")
            if stride_w is not None: opts["strideW"] = stride_w
            if stride_h is not None: opts["strideH"] = stride_h

        elif op_type == "CONCATENATION":
            axis = self._get_scalar_i32(opts_offset, 0)
            fused = self._get_scalar_i8(opts_offset, 1)
            if axis is not None: opts["axis"] = axis
            if fused is not None: opts["fusedActivation"] = ACTIVATION_MAP.get(fused, f"ACT_{fused}")

        elif op_type in ("MEAN", "SUM", "REDUCE_MAX", "REDUCE_MIN", "REDUCE_PROD", "REDUCE_ANY", "REDUCE_ALL"):
            keep_dims = self._get_scalar_bool(opts_offset, 0)
            if keep_dims is not None: opts["keepDims"] = keep_dims

        return opts


def convert(tflite_path: str, output_path: str):
    print(f"Reading: {tflite_path}")
    with open(tflite_path, "rb") as f:
        buf = f.read()

    # Verify FlatBuffer magic/identifier
    magic = buf[4:8]
    if magic != b"TFL3":
        print(f"  Warning: File identifier is {magic!r}, expected b'TFL3'")

    print(f"  File size: {len(buf):,} bytes")

    parser = TFLiteParser(buf)
    graph_json = parser.parse()

    # Post-process: use model description as name
    for sg in graph_json["subgraphs"]:
        print(f"  Subgraph '{sg['name']}': {len(sg['operations'])} ops, {len(sg['tensors'])} tensors")

    # Set model name from filename if not set
    tflite_stem = Path(tflite_path).stem
    if not graph_json["model"].get("name") or graph_json["model"]["name"] == "model":
        graph_json["model"]["name"] = tflite_stem

    print(f"Writing: {output_path}")
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(graph_json, f, indent=2, ensure_ascii=False)
    print(f"  Done. Output size: {Path(output_path).stat().st_size:,} bytes")


def main():
    parser = argparse.ArgumentParser(
        description="Convert TFLite model to Compiler Viewer graph.json"
    )
    parser.add_argument("input", help="Input .tflite file path")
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
