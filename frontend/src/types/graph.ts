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

import { OP_TYPE_COLORS as CFG_OP_TYPE_COLORS, getOpColor as CFG_getOpColor } from '../config';
export const OP_TYPE_COLORS = CFG_OP_TYPE_COLORS;
export const getOpColor = CFG_getOpColor;

export function formatShape(shape: number[]): string {
  if (!shape || shape.length === 0) return 'scalar';
  return shape.join('×');
}
