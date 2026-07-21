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

// Op type color coding (Richer, deeper, and more vibrant palette)
export const OP_TYPE_COLORS: Record<string, string> = {
  // ── TFLite ops ───────────────────────────────────────────────────
  CONV_2D: '#2563eb',
  DEPTHWISE_CONV_2D: '#4f46e5',
  TRANSPOSE_CONV: '#7c3aed',
  FULLY_CONNECTED: '#9333ea',
  AVERAGE_POOL_2D: '#059669',
  MAX_POOL_2D: '#047857',
  L2_POOL_2D: '#065f46',
  ADD: '#d97706',
  MUL: '#b45309',
  SUB: '#92400e',
  DIV: '#78350f',
  SOFTMAX: '#dc2626',
  RELU: '#ea580c',
  RELU6: '#c2410c',
  RESHAPE: '#475569',
  CONCATENATION: '#0891b2',
  PAD: '#334155',
  PADV2: '#334155',
  MEAN: '#6d28d9',
  BATCH_MATMUL: '#c026d3',
  // ── ExecuTorch / ATen ops ────────────────────────────────────────
  CONVOLUTION: '#2563eb',
  CONV2D: '#2563eb',
  LINEAR: '#9333ea',
  ADDMM: '#9333ea',
  MM: '#c026d3',
  BMM: '#c026d3',
  MATMUL: '#c026d3',
  SCALED_DOT_PRODUCT_ATTENTION: '#db2777',
  EMBEDDING: '#7c3aed',
  LAYER_NORM: '#0891b2',
  BATCH_NORM: '#0e7490',
  GROUP_NORM: '#155e75',
  GELU: '#ea580c',
  SILU: '#c2410c',
  HARDSWISH: '#b91c1c',
  HARDSIGMOID: '#991b1b',
  SIGMOID: '#dc2626',
  TANH: '#d97706',
  RELU_: '#ea580c',
  CAT: '#0891b2',
  STACK: '#0e7490',
  SPLIT: '#6d28d9',
  CHUNK: '#5b21b6',
  PERMUTE: '#475569',
  TRANSPOSE: '#475569',
  VIEW: '#475569',
  RESHAPE_: '#475569',
  CONTIGUOUS: '#64748b',
  CLONE: '#64748b',
  SQUEEZE: '#334155',
  UNSQUEEZE: '#334155',
  FLATTEN: '#334155',
  ADAPTIVE_AVG_POOL2D: '#059669',
  AVG_POOL2D: '#059669',
  MAX_POOL2D: '#047857',
  UPSAMPLE_BILINEAR2D: '#0d9488',
  UPSAMPLE_NEAREST2D: '#0d9488',
  DROPOUT: '#64748b',
  SUM: '#6d28d9',
  MEAN_: '#6d28d9',
  MAX: '#047857',
  MIN: '#065f46',
  ARG_MAX: '#047857',
  ARG_MIN: '#065f46',
  TOPK: '#16a34a',
  SORT: '#15803d',
  ARANGE: '#4f46e5',
  ZEROS: '#4f46e5',
  ONES: '#4f46e5',
  FULL: '#4f46e5',
  COPY_: '#64748b',
  DELEGATE: '#57534e',
};

export function getOpColor(type: string): string {
  return OP_TYPE_COLORS[type] ?? '#0284c7';
}

export function formatShape(shape: number[]): string {
  if (!shape || shape.length === 0) return 'scalar';
  return shape.join('×');
}
