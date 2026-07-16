import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  BackgroundVariant,
  useReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { useGraphStore } from '../../stores/graphStore';
import { useElkLayout } from '../../hooks/useElkLayout';
import GraphToolbar from '../../components/graph/GraphToolbar';
import OperationNode, { type OpNodeData } from '../../components/graph/OperationNode';
import TensorNode, { type TensorNodeData } from '../../components/graph/TensorNode';
import ElkEdge from '../../components/graph/ElkEdge';
import { buildGraphNodesAndEdges, type GraphEdge, type GraphNode } from '../../utils/graphBuilder';
import { getOpColor } from '../../types/graph';
import { useNavigate } from 'react-router-dom';
import { GitBranch, FolderOpen } from 'lucide-react';

const nodeTypes = { operation: OperationNode, tensor: TensorNode };
const edgeTypes = { elk: ElkEdge };

function GraphCanvas() {
  const reactFlowInstance = useReactFlow();
  const navigate = useNavigate();

  const graphData = useGraphStore((s) => s.graphData);
  const isLoading = useGraphStore((s) => s.isLoading);
  const isLayoutReady = useGraphStore((s) => s.isLayoutReady);
  const setLayoutReady = useGraphStore((s) => s.setLayoutReady);
  const selectedOpId = useGraphStore((s) => s.selectedOpId);
  const selectedTensorId = useGraphStore((s) => s.selectedTensorId);
  const highlightedOpIds = useGraphStore((s) => s.highlightedOpIds);
  const highlightedTensorIds = useGraphStore((s) => s.highlightedTensorIds);
  const selectOp = useGraphStore((s) => s.selectOp);
  const selectTensor = useGraphStore((s) => s.selectTensor);
  const clearHighlight = useGraphStore((s) => s.clearHighlight);
  const searchQuery = useGraphStore((s) => s.searchQuery);
  const opTypeFilter = useGraphStore((s) => s.opTypeFilter);
  const showTensorsAsNodes = useGraphStore((s) => s.showTensorsAsNodes);
  const showConstantTensors = useGraphStore((s) => s.showConstantTensors);
  const orthogonalEdges = useGraphStore((s) => s.orthogonalEdges);
  const autoFitView = useGraphStore((s) => s.autoFitView);
  const highContrastColors = useGraphStore((s) => s.highContrastColors);
  const getActiveSubgraph = useGraphStore((s) => s.getActiveSubgraph);
  const locateTrigger = useGraphStore((s) => s.locateTrigger);

  const [nodes, setNodes, onNodesChange] = useNodesState<GraphNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<GraphEdge>([]);
  const [minimapVisible] = useState(true);
  const [layoutLoading, setLayoutLoading] = useState(false);

  const { layoutNodes } = useElkLayout();
  const layoutDone = useRef(false);

  const subgraph = getActiveSubgraph();

  // ─── Build nodes & edges from subgraph ─────────────────────────
  const { rawNodes, rawEdges } = useMemo(() => {
    return buildGraphNodesAndEdges(subgraph ?? undefined, {
      showTensorsAsNodes,
      showConstantTensors,
      orthogonalEdges,
    });
  }, [subgraph, showTensorsAsNodes, showConstantTensors, orthogonalEdges]);

  // ─── Run ELK layout when graph changes ─────────────────────────
  useEffect(() => {
    if (!rawNodes.length) return;
    layoutDone.current = false;
    setLayoutReady(false);
    setLayoutLoading(true);

    layoutNodes(rawNodes, rawEdges).then(({ nodes: positioned, edges: routedEdges }) => {
      setNodes(positioned);
      setEdges(routedEdges);
      setLayoutLoading(false);
      setLayoutReady(true);
      layoutDone.current = true;
      // Fit after layout only if there is no selection to zoom to
      setTimeout(() => {
        const state = useGraphStore.getState();
        if (!state.selectedOpId && !state.selectedTensorId) {
          reactFlowInstance.fitView({ padding: 0.1 });
        }
      }, 50);
    });
  }, [rawNodes, rawEdges]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Update node visual states when selection/highlight changes ─
  useEffect(() => {
    const hasSearch = searchQuery.trim().length > 0;
    const hasTypeFilter = opTypeFilter.length > 0;

    setNodes((prev) =>
      prev.map((n) => {
        if (n.type === 'operation') {
          const d = n.data as OpNodeData;
          const matchesSearch = !hasSearch || (
            d.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
            d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            n.id.toLowerCase().includes(searchQuery.toLowerCase())
          );
          const matchesTypeFilter = !hasTypeFilter || opTypeFilter.includes(d.type);
          const dimmed =
            (!matchesSearch && hasSearch) ||
            (!matchesTypeFilter && hasTypeFilter) ||
            (highlightedOpIds.size > 0 && !highlightedOpIds.has(n.id));

          return {
            ...n,
            data: {
              ...d,
              selected: n.id === selectedOpId,
              highlighted: highlightedOpIds.has(n.id),
              dimmed,
            } as OpNodeData,
          };
        } else if (n.type === 'tensor') {
          const d = n.data as TensorNodeData;
          const matchesSearch = !hasSearch || (
            d.dtype.toLowerCase().includes(searchQuery.toLowerCase()) ||
            d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            n.id.toLowerCase().includes(searchQuery.toLowerCase())
          );
          const dimmed =
            (!matchesSearch && hasSearch) ||
            (hasTypeFilter) ||
            (highlightedTensorIds.size > 0 && !highlightedTensorIds.has(n.id));

          return {
            ...n,
            data: {
              ...d,
              selected: n.id === selectedTensorId,
              highlighted: highlightedTensorIds.has(n.id),
              dimmed,
            } as TensorNodeData,
          };
        }
        return n;
      })
    );

    // Update edge styles
    const hasEdgeHighlight = highlightedTensorIds.size > 0;
    setEdges((prev) =>
      prev.map((e) => {
        const tensorId = (e.data as { tensorId: string })?.tensorId;
        const isHighlighted = hasEdgeHighlight && tensorId && highlightedTensorIds.has(tensorId);
        const isDimmed =
          hasEdgeHighlight && !isHighlighted;

        return {
          ...e,
          className: isHighlighted ? 'react-flow__edge--highlighted' : isDimmed ? 'react-flow__edge--dimmed' : '',
          style: {
            stroke: isHighlighted ? 'var(--edge-highlight)' : isDimmed ? 'var(--text-muted)' : 'var(--edge-default)',
            strokeWidth: isHighlighted ? 2.5 : 1.5,
            opacity: isDimmed ? 0.15 : 1,
          },
        };
      })
    );
  }, [selectedOpId, selectedTensorId, highlightedOpIds, highlightedTensorIds, searchQuery, opTypeFilter, rawEdges]);

  // ─── Center on selected node ─────────────────────────────────────
  useEffect(() => {
    if (!isLayoutReady || !autoFitView) return;

    if (selectedOpId) {
      reactFlowInstance.fitView({ nodes: [{ id: selectedOpId }], duration: 800, maxZoom: 1.2 });
    } else if (selectedTensorId) {
      if (showTensorsAsNodes) {
        reactFlowInstance.fitView({ nodes: [{ id: selectedTensorId }], duration: 800, maxZoom: 1.2 });
      } else {
        const tensor = getActiveSubgraph()?.tensors.find(t => t.id === selectedTensorId);
        const targetOpId = tensor?.producer ?? tensor?.consumers[0];
        if (targetOpId) {
          reactFlowInstance.fitView({ nodes: [{ id: targetOpId }], duration: 800, maxZoom: 1.2 });
        }
      }
    }
  }, [selectedOpId, selectedTensorId, isLayoutReady, showTensorsAsNodes, autoFitView, reactFlowInstance, getActiveSubgraph, locateTrigger]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type === 'operation') {
        selectOp(node.id);
      } else if (node.type === 'tensor') {
        selectTensor(node.id);
      }
      clearHighlight();
    },
    [selectOp, selectTensor, clearHighlight]
  );

  const onEdgeClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => {
      const tensorId = (edge.data as { tensorId: string })?.tensorId;
      if (tensorId) selectTensor(tensorId);
    },
    [selectTensor]
  );

  const onPaneClick = useCallback(() => {
    selectOp(null);
    clearHighlight();
  }, [selectOp, clearHighlight]);

  if (!graphData) {
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, color: 'var(--text-muted)' }}>
        <GitBranch size={48} style={{ opacity: 0.2 }} />
        <div>
          <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center', marginBottom: 8 }}>
            No Graph Loaded
          </div>
          <div style={{ fontSize: 13, textAlign: 'center' }}>
            Open a workspace or JSON file from the{' '}
            <span
              style={{ color: 'var(--accent)', cursor: 'pointer' }}
              onClick={() => navigate('/project')}
            >
              <FolderOpen size={12} style={{ display: 'inline' }} /> Project page
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={highContrastColors ? 'graph-canvas graph-canvas--high-contrast' : 'graph-canvas'} style={{ width: '100%', height: '100%' }}>
      {(layoutLoading || isLoading) && (
        <div className="layout-loader">
          <div className="spinner" />
          <div className="loader-text">
            {isLoading ? 'Loading graph data…' : 'Computing layout with ELK.js…'}
          </div>
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onEdgeClick={onEdgeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        minZoom={0.02}
        maxZoom={4}
        style={{ width: '100%', height: '100%' }}
        defaultEdgeOptions={{
          style: { stroke: 'var(--edge-default)', strokeWidth: 1.5 },
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1}
          color="rgba(0,0,0,0.1)"
        />
        <Controls
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            borderRadius: 8,
          }}
        />
        {minimapVisible && (
          <MiniMap
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
            }}
            nodeColor={(n) => {
              const d = n.data as OpNodeData;
              return getOpColor(d.type);
            }}
            maskColor="rgba(246,247,249,0.7)"
          />
        )}
      </ReactFlow>
    </div>
  );
}

export default function GraphPage() {
  const [minimapVisible] = useState(true);
  const fitViewRef = useRef<(() => void) | null>(null);

  return (
    <>
      <GraphToolbar
        onFitView={() => fitViewRef.current?.()}
        onToggleMinimap={() => undefined}
        minimapVisible={minimapVisible}
      />
      <div style={{ flex: 1, minHeight: 0, width: '100%', position: 'relative' }}>
        <ReactFlowProvider>
          <GraphCanvasWithFitRef minimapVisible={minimapVisible} fitViewRef={fitViewRef} />
        </ReactFlowProvider>
      </div>
    </>
  );
}

function GraphCanvasWithFitRef({
  minimapVisible: _minimapVisible,
  fitViewRef,
}: {
  minimapVisible: boolean;
  fitViewRef: React.MutableRefObject<(() => void) | null>;
}) {
  const { fitView } = useReactFlow();
  fitViewRef.current = () => fitView({ padding: 0.1, duration: 400 });
  return <GraphCanvas />;
}

// This wrapper is needed because GraphPage uses ReactFlowProvider internally
// but the toolbar is outside. We re-export it as the page component.
