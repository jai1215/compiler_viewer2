import type { Node, Edge } from '@xyflow/react';
import type { Subgraph } from './types';

export type GraphNode = Node<Record<string, unknown>>;
export type GraphEdge = Edge<Record<string, unknown>>;
export interface BuildOptions {
  showTensorsAsNodes?: boolean;
  showConstantTensors?: boolean;
}

/** The operations' ordered input slots are authoritative, including repeated inputs. */
export function buildGraphNodesAndEdges(subgraph: Subgraph | undefined, options: BuildOptions = {}) {
  if (!subgraph) return { rawNodes: [] as GraphNode[], rawEdges: [] as GraphEdge[] };
  const inputs = new Set(subgraph.inputs);
  const outputs = new Set(subgraph.outputs);
  const tensors = new Map(subgraph.tensors.map(t => [t.id, t]));
  const producers = new Map<string, string>();
  for (const op of subgraph.operations) for (const id of op.outputs) producers.set(id, op.id);
  const visibleTensors = new Set(subgraph.tensors.filter(t =>
    inputs.has(t.id) || outputs.has(t.id) ||
    (options.showTensorsAsNodes && (producers.has(t.id) || options.showConstantTensors))
  ).map(t => t.id));

  const rawNodes: GraphNode[] = subgraph.operations.map(op => ({
    id: op.id, type: 'operation', position: { x: 0, y: 0 },
    data: {
      opId: op.id, index: op.index, type: op.type, name: op.name,
      inputShapes: op.inputs.map(id => tensors.get(id)?.shape ?? []),
      outputShapes: op.outputs.map(id => tensors.get(id)?.shape ?? []),
      layerIdx: op.options?.layer_idx,
      isInput: op.inputs.some(id => inputs.has(id)),
      isOutput: op.outputs.some(id => outputs.has(id)),
    },
  }));
  for (const t of subgraph.tensors) if (visibleTensors.has(t.id)) rawNodes.push({
    id: `tensor:${t.id}`, type: 'tensor', position: { x: 0, y: 0 },
    data: { tensorId: t.id, name: t.name, shape: t.shape, dtype: t.dtype,
      isConstant: t.isConstant && !inputs.has(t.id),
      isModelInput: inputs.has(t.id), isModelOutput: outputs.has(t.id) },
  });

  const rawEdges: GraphEdge[] = [];
  function connect(source: string, target: string, tensorId: string, inputIndex?: number) {
    const tensor = tensors.get(tensorId);
    rawEdges.push({
      id: JSON.stringify([source, target, tensorId, inputIndex ?? 'output']), source, target,
      data: { tensorId, inputIndex, tensorName: tensor?.name, shape: tensor?.shape, dtype: tensor?.dtype },
    });
  }
  for (const id of visibleTensors) {
    const producer = producers.get(id);
    if (producer !== undefined) connect(producer, `tensor:${id}`, id);
  }
  for (const op of subgraph.operations) op.inputs.forEach((id, slot) => {
    const source = visibleTensors.has(id) ? `tensor:${id}` : producers.get(id);
    if (source !== undefined) connect(source, op.id, id, slot);
  });
  return { rawNodes, rawEdges };
}
