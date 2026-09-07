import { useEffect, useMemo, useState, useImperativeHandle, useRef, useCallback, type Ref } from 'react';
import { ReactFlow, ReactFlowProvider, Background, Controls, MiniMap, MarkerType, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './graph-viewer.css';
import { buildGraphNodesAndEdges, type BuildOptions, type GraphNode as FlowNode, type GraphEdge } from './buildGraph';
import { layoutGraph, type LayoutResult } from './layout';
import type { Subgraph } from './types';
import { getOpColor } from './colors';
import GraphNode from './GraphNode';
import RoutedEdge from './RoutedEdge';
import LayerGroupNode from './LayerGroupNode';

export interface GraphSelection { kind: 'operation' | 'tensor' | 'layer'; id: string }
export interface GraphViewerHandle { fit: () => void; focus: (selection: GraphSelection) => void }
export interface GraphViewerProps extends BuildOptions {
  subgraph?: Subgraph | null;
  selection?: GraphSelection | null;
  onSelect?: (selection: GraphSelection | null) => void;
  onLayoutReady?: (ready: boolean) => void;
  onError?: (error: Error) => void;
  viewerRef?: Ref<GraphViewerHandle>;
  searchQuery?: string;
  opTypeFilter?: readonly string[];
  highlightedOpIds?: ReadonlySet<string>;
  highlightedTensorIds?: ReadonlySet<string>;
  showLayers?: boolean;
  minimapVisible?: boolean;
  highContrastColors?: boolean;
  autoFitSelection?: boolean;
  locateTrigger?: number;
  edgeStyle?: 'rounded' | 'orthogonal';
}
const nodeTypes = { operation: GraphNode, tensor: GraphNode, layerGroup: LayerGroupNode };
const edgeTypes = { elk: RoutedEdge };
const EMPTY: LayoutResult = { nodes: [], edges: [] };

function Canvas(props: GraphViewerProps) {
  const { subgraph, selection, showTensorsAsNodes = false, showConstantTensors = false,
    showLayers = false, minimapVisible = true, autoFitSelection = true } = props;
  const flow = useReactFlow();
  const container = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  const raw = useMemo(() => buildGraphNodesAndEdges(subgraph ?? undefined,
    { showTensorsAsNodes, showConstantTensors }), [subgraph, showTensorsAsNodes, showConstantTensors]);

  useEffect(() => {
    let cancelled = false;
    setLayout(EMPTY);
    setError(null);
    setBusy(raw.rawNodes.length > 0);
    callbacks.current.onLayoutReady?.(false);
    layoutGraph(raw.rawNodes, raw.rawEdges).then(result => {
      if (cancelled) return;
      setLayout(result);
      setBusy(false);
      callbacks.current.onLayoutReady?.(true);
    }).catch((reason: unknown) => {
      if (cancelled) return;
      const failure = reason instanceof Error ? reason : new Error(String(reason));
      setBusy(false);
      setError(failure.message);
      callbacks.current.onError?.(failure);
    });
    return () => { cancelled = true; };
  }, [raw]);

  const focus = useCallback((s: GraphSelection) => {
    let id: string | undefined = s.kind === 'layer' ? `layer-${s.id}` : s.id;
    if (s.kind === 'tensor') {
      const tensor = subgraph?.tensors.find(t => t.id === s.id);
      id = layout.nodes.some(n => n.id === `tensor:${s.id}`) ? `tensor:${s.id}` : tensor?.producer ?? tensor?.consumers[0];
    }
    if (id) void flow.fitView({ nodes: [{ id }], padding: 0.3, duration: 350, maxZoom: 1.2 });
  }, [layout, subgraph, flow]);
  useImperativeHandle(props.viewerRef, () => ({
    fit: () => { void flow.fitView({ padding: 0.1, duration: 300 }); }, focus,
  }));
  useEffect(() => {
    if (!layout.nodes.length) return;
    // Wait until React Flow has committed the new nodes and handles.
    const timer = setTimeout(() => {
      const current = callbacks.current;
      if (current.selection && current.autoFitSelection !== false) focus(current.selection);
      else {
        // Start at a readable scale at the graph entrance; Fit remains available for overview.
        const left = Math.min(...layout.nodes.map(n => n.position.x));
        const right = Math.max(...layout.nodes.map(n => n.position.x + n.width!));
        const top = Math.min(...layout.nodes.map(n => n.position.y));
        const width = container.current?.clientWidth ?? 800;
        const zoom = Math.max(0.35, Math.min(1, (width - 80) / (right - left)));
        void flow.setViewport({ x: width / 2 - (left + right) / 2 * zoom, y: 36 - top * zoom, zoom });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [layout, flow, focus]);
  const selectionKind = selection?.kind;
  const selectionId = selection?.id;
  useEffect(() => {
    if (selectionKind && selectionId !== undefined && autoFitSelection && layout.nodes.length)
      focus({ kind: selectionKind, id: selectionId });
  }, [selectionKind, selectionId, autoFitSelection, props.locateTrigger, focus, layout.nodes.length]);

  const nodes = useMemo<FlowNode[]>(() => {
    const query = props.searchQuery?.trim().toLowerCase();
    const visualNodes = layout.nodes.map(n => {
      const tensor = n.type === 'tensor';
      const id = tensor ? String(n.data.tensorId) : n.id;
      const highlightedIds = tensor ? props.highlightedTensorIds : props.highlightedOpIds;
      const matches = !query || [id, n.data.name, n.data.type, n.data.dtype].some(v => String(v ?? '').toLowerCase().includes(query));
      const typeMatch = !props.opTypeFilter?.length || (!tensor && props.opTypeFilter.includes(String(n.data.type)));
      return { ...n, data: { ...n.data,
        selected: selection?.id === id && selection.kind === (tensor ? 'tensor' : 'operation'),
        highlighted: highlightedIds?.has(id),
        dimmed: !matches || !typeMatch || (!!highlightedIds?.size && !highlightedIds.has(id)),
        highContrastColors: props.highContrastColors,
      } };
    });
    if (!showLayers) return visualNodes;
    const byId = new Map(layout.nodes.map(n => [n.id, n]));
    const layers: FlowNode[] = [];
    for (const layer of subgraph?.layers ?? []) {
      const members = layer.op_idx.map(i => byId.get(String(i))).filter((n): n is FlowNode => !!n);
      if (!members.length) continue;
      const x = Math.min(...members.map(n => n.position.x)) - 12;
      const y = Math.min(...members.map(n => n.position.y)) - 18;
      const width = Math.max(...members.map(n => n.position.x + n.width!)) - x + 12;
      const height = Math.max(...members.map(n => n.position.y + n.height!)) - y + 12;
      layers.push({ id: `layer-${layer.idx}`, type: 'layerGroup', position: { x, y }, width, height,
        draggable: false, zIndex: -1, data: { layerIdx: layer.idx, opTypes: layer.op_types,
          opFusionMode: layer.op_fusion_mode, width, height,
          selected: selection?.kind === 'layer' && selection.id === String(layer.idx) } });
    }
    return [...layers, ...visualNodes];
  }, [layout, selection?.kind, selection?.id, props.searchQuery, props.opTypeFilter,
    props.highlightedOpIds, props.highlightedTensorIds, props.highContrastColors, showLayers, subgraph]);
  const edges = useMemo<GraphEdge[]>(() => layout.edges.map(e => {
    const id = String(e.data?.tensorId);
    const selected = selection?.kind === 'tensor' && selection.id === id;
    const highlighted = selected || props.highlightedTensorIds?.has(id);
    const dimmed = !highlighted && !!props.highlightedTensorIds?.size;
    const stroke = highlighted ? '#d97706' : 'var(--gv-edge)';
    return { ...e, data: { ...e.data, squareCorners: props.edgeStyle === 'orthogonal' },
      markerEnd: { type: MarkerType.ArrowClosed, width: 10, height: 10, color: stroke },
      style: { stroke, strokeWidth: highlighted ? 2.5 : 1.35, opacity: dimmed ? 0.15 : 1 },
    };
  }), [layout, props.highlightedTensorIds, props.edgeStyle, selection?.kind, selection?.id]);

  return <div ref={container} className="graph-viewer" aria-label="Neural network graph" aria-busy={busy}>
    {busy && <div className="gv-status" role="status">Computing graph layout…</div>}
    {error && <div className="gv-status" role="alert">Graph layout failed: {error}</div>}
    {!busy && !error && !nodes.length && <div className="gv-status">No graph nodes</div>}
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false} deleteKeyCode={null}
      minZoom={0.02} maxZoom={4} proOptions={{ hideAttribution: true }}
      onNodeClick={(_, n) => props.onSelect?.({
        kind: n.type === 'tensor' ? 'tensor' : n.type === 'layerGroup' ? 'layer' : 'operation',
        id: String(n.type === 'tensor' ? n.data.tensorId : n.type === 'layerGroup' ? n.data.layerIdx : n.id),
      })}
      onEdgeClick={(_, e) => props.onSelect?.({ kind: 'tensor', id: String(e.data?.tensorId) })}
      onPaneClick={() => props.onSelect?.(null)}>
      <Background gap={24} size={0.7} color="var(--gv-grid)" />
      <Controls showInteractive={false} />
      {minimapVisible && <MiniMap pannable zoomable nodeColor={n => getOpColor(String(n.data.type ?? ''))} />}
    </ReactFlow>
  </div>;
}

/** Self-contained provider: multiple viewers can coexist in any React application. */
export function GraphViewer(props: GraphViewerProps) {
  return <ReactFlowProvider><Canvas {...props} /></ReactFlowProvider>;
}
