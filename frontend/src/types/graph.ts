// ────────────────────────────────────────────────────────────────
// Compiler Viewer – Shared Type Definitions
// ────────────────────────────────────────────────────────────────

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

export interface Subgraph {
  id: string;
  name: string;
  inputs: string[];   // tensor ids
  outputs: string[];  // tensor ids
  operations: Operation[];
  tensors: Tensor[];
}

export interface GraphModel {
  name: string;
  format: string;
  flatbufferVersion?: number;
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
};

export function getOpColor(type: string): string {
  return OP_TYPE_COLORS[type] ?? '#4b5563';
}

export function formatShape(shape: number[]): string {
  if (!shape || shape.length === 0) return 'scalar';
  return shape.join('×');
}
