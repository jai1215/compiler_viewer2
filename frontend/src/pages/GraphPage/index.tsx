import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGraphStore } from '../../stores/graphStore';
import GraphToolbar from '../../components/graph/GraphToolbar';
import { GraphViewer, type GraphViewerHandle, type GraphSelection } from '../../features/graph-viewer';

/** Application bridge. The viewer itself knows nothing about Zustand or navigation. */
export default function GraphPage() {
  const state = useGraphStore();
  const navigate = useNavigate();
  const viewerRef = useRef<GraphViewerHandle>(null);
  const [minimapVisible, setMinimapVisible] = useState(true);
  const selection: GraphSelection | null = state.selectedOpId !== null
    ? { kind: 'operation', id: state.selectedOpId }
    : state.selectedTensorId !== null ? { kind: 'tensor', id: state.selectedTensorId }
    : state.selectedLayerIdx !== null ? { kind: 'layer', id: String(state.selectedLayerIdx) } : null;

  function select(value: GraphSelection | null) {
    if (!value) { state.selectOp(null); state.clearHighlight(); }
    else if (value.kind === 'operation') state.selectOp(value.id);
    else if (value.kind === 'tensor') state.selectTensor(value.id);
    else state.selectLayer(Number(value.id));
  }
  return <>
    <GraphToolbar onFitView={() => viewerRef.current?.fit()}
      onToggleMinimap={() => setMinimapVisible(v => !v)} minimapVisible={minimapVisible} />
    <div style={{ flex: 1, minHeight: 0, width: '100%', position: 'relative' }}>
      {state.graphData ? <GraphViewer
        subgraph={state.getActiveSubgraph()} viewerRef={viewerRef}
        selection={selection} onSelect={select} onLayoutReady={state.setLayoutReady}
        onError={e => state.setError(e.message)}
        searchQuery={state.searchQuery} opTypeFilter={state.opTypeFilter}
        highlightedOpIds={state.highlightedOpIds} highlightedTensorIds={state.highlightedTensorIds}
        showTensorsAsNodes={state.showTensorsAsNodes} showConstantTensors={state.showConstantTensors}
        showLayers={state.showLayers} minimapVisible={minimapVisible}
        highContrastColors={state.highContrastColors} autoFitSelection={state.autoFitView}
        locateTrigger={state.locateTrigger}
        edgeStyle={state.edgeRoutingMode === 'step' ? 'orthogonal' : 'rounded'}
      /> : <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
        <p>No Graph Loaded</p>
        <button className="btn" onClick={() => navigate('/project')}>Open a workspace or graph JSON</button>
      </div>}
    </div>
  </>;
}
