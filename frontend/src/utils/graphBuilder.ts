import type { Node, Edge } from '@xyflow/react';
import type { Subgraph } from '../types/graph';
import type { OpNodeData } from '../components/graph/OperationNode';
import type { TensorNodeData } from '../components/graph/TensorNode';

export type GraphNode = Node<Record<string, unknown>>;
export type GraphEdge = Edge<Record<string, unknown>>;

interface BuildOptions {
  showTensorsAsNodes: boolean;
  showConstantTensors: boolean;
  orthogonalEdges: boolean;
}

export function buildGraphNodesAndEdges(
  subgraph: Subgraph | undefined,
  options: BuildOptions
): { rawNodes: GraphNode[]; rawEdges: GraphEdge[] } {
  if (!subgraph) return { rawNodes: [], rawEdges: [] };

  const { showTensorsAsNodes, showConstantTensors, orthogonalEdges } = options;

  const inputTensorIds = new Set(subgraph.inputs);
  const outputTensorIds = new Set(subgraph.outputs);

  const isInputOp = (op: (typeof subgraph.operations)[0]) =>
    op.inputs.some((tid) => inputTensorIds.has(tid));
  const isOutputOp = (op: (typeof subgraph.operations)[0]) =>
    op.outputs.some((tid) => outputTensorIds.has(tid));

  const tensorById = new Map(subgraph.tensors.map((t) => [t.id, t]));

  const rawNodes: GraphNode[] = subgraph.operations.map((op) => {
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
        layerIdx: op.options?.layer_idx as number | undefined,
        isInput: isInputOp(op),
        isOutput: isOutputOp(op),
        dimmed: false,
        highlighted: false,
        selected: false,
      } as OpNodeData,
    };
  });

  const rawEdges: GraphEdge[] = [];
  const edgeSet = new Set<string>();

  if (showTensorsAsNodes) {
    // Add Tensors as Nodes
    for (const tensor of subgraph.tensors) {
      if (!tensor.producer && tensor.consumers.length === 0) continue;

      const isConstant = tensor.producer === null;
      if (isConstant && !showConstantTensors) continue;

      const tensorNodeId = `tensor:${tensor.id}`;

      rawNodes.push({
        id: tensorNodeId,
        type: 'tensor',
        position: { x: 0, y: 0 },
        data: {
          tensorId: tensor.id,
          name: tensor.name,
          shape: tensor.shape,
          dtype: tensor.dtype,
          isConstant,
          isModelInput: inputTensorIds.has(tensor.id),
          isModelOutput: outputTensorIds.has(tensor.id),
          dimmed: false,
          highlighted: false,
          selected: false,
        } as TensorNodeData,
      });

      // Edges: op -> tensor
      if (tensor.producer) {
        const eid = `${tensor.producer}->${tensorNodeId}`;
        if (!edgeSet.has(eid)) {
          edgeSet.add(eid);
          rawEdges.push({
            id: eid,
            source: tensor.producer,
            target: tensorNodeId,
            type: orthogonalEdges ? 'step' : 'default',
            data: { tensorId: tensor.id },
            animated: false,
            style: { stroke: 'var(--edge-default)' },
          });
        }
      }

      // Edges: tensor -> op
      for (const consumerId of tensor.consumers) {
        const eid = `${tensorNodeId}->${consumerId}`;
        if (!edgeSet.has(eid)) {
          edgeSet.add(eid);
          rawEdges.push({
            id: eid,
            source: tensorNodeId,
            target: consumerId,
            type: orthogonalEdges ? 'step' : 'default',
            data: { tensorId: tensor.id },
            animated: false,
            style: { stroke: 'var(--edge-default)' },
          });
        }
      }
    }
  } else {
    // Model Input / Output Tensors are ALWAYS shown as nodes
    for (const tensor of subgraph.tensors) {
      const isModelInput = inputTensorIds.has(tensor.id);
      const isModelOutput = outputTensorIds.has(tensor.id);

      if (isModelInput || isModelOutput) {
        const tensorNodeId = `tensor:${tensor.id}`;

        rawNodes.push({
          id: tensorNodeId,
          type: 'tensor',
          position: { x: 0, y: 0 },
          data: {
            tensorId: tensor.id,
            name: tensor.name,
            shape: tensor.shape,
            dtype: tensor.dtype,
            isConstant: tensor.producer === null,
            isModelInput,
            isModelOutput,
            dimmed: false,
            highlighted: false,
            selected: false,
          } as TensorNodeData,
        });

        // Edges: Model Input -> op
        if (isModelInput) {
          for (const consumerId of tensor.consumers) {
            const eid = `${tensorNodeId}->${consumerId}`;
            if (!edgeSet.has(eid)) {
              edgeSet.add(eid);
              rawEdges.push({
                id: eid,
                source: tensorNodeId,
                target: consumerId,
                type: orthogonalEdges ? 'step' : 'default',
                data: { tensorId: tensor.id },
                animated: false,
                style: { stroke: 'var(--edge-default)' },
              });
            }
          }
        }

        // Edges: op -> Model Output
        if (isModelOutput && tensor.producer) {
          const eid = `${tensor.producer}->${tensorNodeId}`;
          if (!edgeSet.has(eid)) {
            edgeSet.add(eid);
            rawEdges.push({
              id: eid,
              source: tensor.producer,
              target: tensorNodeId,
              type: orthogonalEdges ? 'step' : 'default',
              data: { tensorId: tensor.id },
              animated: false,
              style: { stroke: 'var(--edge-default)' },
            });
          }
        }
      }
    }

    // Original logic: tensors as edges directly between ops (excluding model inputs/outputs)
    for (const tensor of subgraph.tensors) {
      if (!tensor.producer) continue;
      
      const isModelInput = inputTensorIds.has(tensor.id);
      const isModelOutput = outputTensorIds.has(tensor.id);
      // Skip direct Op-to-Op edge if we already render this tensor as a separate Model IO node
      if (isModelInput || isModelOutput) continue;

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
          style: { stroke: 'var(--edge-default)' },
        });
      }
    }
  }

  return { rawNodes, rawEdges };
}
