// ────────────────────────────────────────────────────────────────
// Compiler Viewer – Shared Type Definitions
// ────────────────────────────────────────────────────────────────

export type EdgeRoutingMode = 'dynamic-elk' | 'step' | 'bezier' | 'straight';

export interface Quantization {
  scale: number[];
  zeroPoint: number[];
  quantizedDimension: number | null;
}

export interface Tensor {
  id: string;
  index: number;
  name: string;
  shape: number[];
  dtype: string;
  isConstant: boolean;
  bufferIndex: number;
  isVariable?: boolean;
  producer: string | null;
  consumers: string[];
  quantization: Quantization;
}

export interface Operation {
  id: string;
  index: number;
  name: string;
  type: string;
  inputs: string[];    // tensor ids
  outputs: string[];   // tensor ids
  options: Record<string, unknown>;
}

export interface LayerInfo {
  idx: number;
  op_idx: number[];
  op_types: string[];
  input_idx?: number[];
  output_idx?: number[];
  prev_layer_idx?: number[];
  next_layer_idx?: number[];
  op_fusion_mode?: string;
  prev_tcm_fusion?: string;
  next_tcm_fusion?: string;
  c_axis?: number;
}

export interface Subgraph {
  id: string;
  name: string;
  inputs: string[];   // tensor ids
  outputs: string[];  // tensor ids
  operations: Operation[];
  tensors: Tensor[];
  layers?: LayerInfo[];
}

export interface GraphModel {
  name: string;
  /** e.g. 'TFLite' | 'ExecuTorch' | 'TorchScript' | 'PyTorch-Checkpoint' */
  format: string;
  /** TFLite: flatbuffer schema version */
  flatbufferVersion?: number;
  /** ExecuTorch: program schema version */
  executorchVersion?: number;
}

export interface GraphData {
  schemaVersion: string;
  model: GraphModel;
  subgraphs: Subgraph[];
}

export interface ProjectInfo {
  path: string;
  name: string | null;
  graph_json_path: string | null;
  manifest: Record<string, unknown> | null;
}

// Maps for quick lookup
export interface GraphLookup {
  tensorsById: Map<string, Tensor>;
  operationsById: Map<string, Operation>;
}

export function buildLookup(subgraph: Subgraph): GraphLookup {
  const tensorsById = new Map<string, Tensor>();
  const operationsById = new Map<string, Operation>();
  for (const t of subgraph.tensors) tensorsById.set(t.id, t);
  for (const op of subgraph.operations) operationsById.set(op.id, op);
  return { tensorsById, operationsById };
}

// Op type color coding
export const OP_TYPE_COLORS: Record<string, string> = {
  // ── TFLite ops ───────────────────────────────────────────────────
  CONV_2D: '#3b82f6',
  DEPTHWISE_CONV_2D: '#6366f1',
  TRANSPOSE_CONV: '#8b5cf6',
  FULLY_CONNECTED: '#a855f7',
  AVERAGE_POOL_2D: '#10b981',
  MAX_POOL_2D: '#059669',
  L2_POOL_2D: '#047857',
  ADD: '#f59e0b',
  MUL: '#d97706',
  SUB: '#b45309',
  DIV: '#92400e',
  SOFTMAX: '#ef4444',
  RELU: '#f97316',
  RELU6: '#ea580c',
  RESHAPE: '#64748b',
  CONCATENATION: '#0891b2',
  PAD: '#475569',
  PADV2: '#475569',
  MEAN: '#7c3aed',
  BATCH_MATMUL: '#db2777',
  // ── ExecuTorch / ATen ops ────────────────────────────────────────
  CONVOLUTION: '#3b82f6',
  CONV2D: '#3b82f6',
  LINEAR: '#a855f7',
  ADDMM: '#a855f7',
  MM: '#db2777',
  BMM: '#db2777',
  MATMUL: '#db2777',
  SCALED_DOT_PRODUCT_ATTENTION: '#ec4899',
  EMBEDDING: '#8b5cf6',
  LAYER_NORM: '#06b6d4',
  BATCH_NORM: '#0891b2',
  GROUP_NORM: '#0e7490',
  GELU: '#f97316',
  SILU: '#ea580c',
  HARDSWISH: '#dc2626',
  HARDSIGMOID: '#b91c1c',
  SIGMOID: '#ef4444',
  TANH: '#f59e0b',
  RELU_: '#f97316',
  CAT: '#0891b2',
  STACK: '#0e7490',
  SPLIT: '#7c3aed',
  CHUNK: '#6d28d9',
  PERMUTE: '#64748b',
  TRANSPOSE: '#64748b',
  VIEW: '#64748b',
  RESHAPE_: '#64748b',
  CONTIGUOUS: '#94a3b8',
  CLONE: '#94a3b8',
  SQUEEZE: '#475569',
  UNSQUEEZE: '#475569',
  FLATTEN: '#475569',
  ADAPTIVE_AVG_POOL2D: '#10b981',
  AVG_POOL2D: '#10b981',
  MAX_POOL2D: '#059669',
  UPSAMPLE_BILINEAR2D: '#14b8a6',
  UPSAMPLE_NEAREST2D: '#14b8a6',
  DROPOUT: '#94a3b8',
  SUM: '#7c3aed',
  MEAN_: '#7c3aed',
  MAX: '#059669',
  MIN: '#047857',
  ARG_MAX: '#059669',
  ARG_MIN: '#047857',
  TOPK: '#22c55e',
  SORT: '#16a34a',
  ARANGE: '#6366f1',
  ZEROS: '#6366f1',
  ONES: '#6366f1',
  FULL: '#6366f1',
  COPY_: '#94a3b8',
  DELEGATE: '#78716c',
};

export function getOpColor(type: string): string {
  return OP_TYPE_COLORS[type] ?? '#4b5563';
}

export function formatShape(shape: number[]): string {
  if (!shape || shape.length === 0) return 'scalar';
  return shape.join('×');
}
