import { type Node, type Edge } from '@xyflow/react';
import type { Subgraph } from '../types/graph';
import type { OpNodeData } from '../components/graph/OperationNode';
import type { TensorNodeData } from '../components/graph/TensorNode';

interface BuildOptions {
  showTensorsAsNodes: boolean;
  showConstantTensors: boolean;
  orthogonalEdges: boolean;
  edgeThickness: number;
}

export function buildGraphNodesAndEdges(
  subgraph: Subgraph | undefined,
  options: BuildOptions
): { rawNodes: Node[]; rawEdges: Edge[] } {
  if (!subgraph) return { rawNodes: [], rawEdges: [] };

  const { showTensorsAsNodes, showConstantTensors, orthogonalEdges, edgeThickness } = options;

  const inputTensorIds = new Set(subgraph.inputs);
  const outputTensorIds = new Set(subgraph.outputs);

  const isInputOp = (op: (typeof subgraph.operations)[0]) =>
    op.inputs.some((tid) => inputTensorIds.has(tid));
  const isOutputOp = (op: (typeof subgraph.operations)[0]) =>
    op.outputs.some((tid) => outputTensorIds.has(tid));

  const tensorById = new Map(subgraph.tensors.map((t) => [t.id, t]));

  const rawNodes: Node[] = subgraph.operations.map((op) => {
    const inputShapes = op.inputs.map((tid) => tensorById.get(tid)?.shape ?? []);
    const outputShapes = op.outputs.map((tid) => tensorById.get(tid)?.shape ?? []);

    return {
      id: op.id,
      type: 'operation',
      position: { x: 0, y: 0 },
      data: {
        opId: op.id,
        index: op.index,
        type: op.type,
        name: op.name,
        inputShapes,
        outputShapes,
        isInput: isInputOp(op),
        isOutput: isOutputOp(op),
        dimmed: false,
        highlighted: false,
        selected: false,
      } as OpNodeData,
    };
  });

  const rawEdges: Edge[] = [];
  const edgeSet = new Set<string>();

  if (showTensorsAsNodes) {
    // Add Tensors as Nodes
    for (const tensor of subgraph.tensors) {
      if (!tensor.producer && tensor.consumers.length === 0) continue;

      const isConstant = tensor.producer === null;
      if (isConstant && !showConstantTensors) continue;

      rawNodes.push({
        id: tensor.id,
        type: 'tensor',
        position: { x: 0, y: 0 },
        data: {
          tensorId: tensor.id,
          name: tensor.name,
          shape: tensor.shape,
          dtype: tensor.dtype,
          isConstant,
          dimmed: false,
          highlighted: false,
          selected: false,
        } as TensorNodeData,
      });

      // Edges: op -> tensor
      if (tensor.producer) {
        const eid = `${tensor.producer}->${tensor.id}`;
        if (!edgeSet.has(eid)) {
          edgeSet.add(eid);
          rawEdges.push({
            id: eid,
            source: tensor.producer,
            target: tensor.id,
            type: orthogonalEdges ? 'step' : 'default',
            data: { tensorId: tensor.id },
            animated: false,
            style: { stroke: 'var(--edge-default)', strokeWidth: edgeThickness },
          });
        }
      }

      // Edges: tensor -> op
      for (const consumerId of tensor.consumers) {
        const eid = `${tensor.id}->${consumerId}`;
        if (!edgeSet.has(eid)) {
          edgeSet.add(eid);
          rawEdges.push({
            id: eid,
            source: tensor.id,
            target: consumerId,
            type: orthogonalEdges ? 'step' : 'default',
            data: { tensorId: tensor.id },
            animated: false,
            style: { stroke: 'var(--edge-default)', strokeWidth: edgeThickness },
          });
        }
      }
    }
  } else {
    // Original logic: tensors as edges directly between ops
    for (const tensor of subgraph.tensors) {
      if (!tensor.producer) continue;
      for (const consumerId of tensor.consumers) {
        const eid = `${tensor.producer}->${consumerId}::${tensor.id}`;
        if (edgeSet.has(eid)) continue;
        edgeSet.add(eid);
        rawEdges.push({
          id: eid,
          source: tensor.producer,
          target: consumerId,
          type: orthogonalEdges ? 'step' : 'default',
          data: { tensorId: tensor.id, tensorName: tensor.name, shape: tensor.shape, dtype: tensor.dtype },
          animated: false,
          style: { stroke: 'var(--edge-default)', strokeWidth: edgeThickness },
        });
      }
    }
  }

  return { rawNodes, rawEdges };
}
