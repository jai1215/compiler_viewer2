import { create } from 'zustand';
import type { GraphData, Subgraph, Operation, Tensor, LayerInfo, EdgeRoutingMode } from '../types/graph';

interface GraphState {
  graphData: GraphData | null;
  graphPath: string | null;
  activeSubgraphIndex: number;
  isLoading: boolean;
  isLayoutReady: boolean;
  error: string | null;

  // Selection
  selectedOpId: string | null;
  selectedTensorId: string | null;
  selectedLayerIdx: number | null;

  // Highlight (upstream/downstream)
  highlightedOpIds: Set<string>;
  highlightedTensorIds: Set<string>;

  // Search / filter
  searchQuery: string;
  opTypeFilter: string[];
  showTensorsAsNodes: boolean;
  showConstantTensors: boolean;
  orthogonalEdges: boolean;
  edgeRoutingMode: EdgeRoutingMode;
  autoFitView: boolean;
  highContrastColors: boolean;
  showLayers: boolean;
  locateTrigger: number;

  // Actions
  setGraphData: (data: GraphData | null, path?: string) => void;
  setLoading: (v: boolean) => void;
  setLayoutReady: (v: boolean) => void;
  setError: (e: string | null) => void;
  selectOp: (id: string | null) => void;
  selectTensor: (id: string | null) => void;
  selectLayer: (idx: number | null) => void;
  setHighlight: (opIds: Set<string>, tensorIds: Set<string>) => void;
  clearHighlight: () => void;
  setSearchQuery: (q: string) => void;
  setOpTypeFilter: (types: string[]) => void;
  toggleTensorsAsNodes: () => void;
  toggleConstantTensors: () => void;
  toggleOrthogonalEdges: () => void;
  setEdgeRoutingMode: (mode: EdgeRoutingMode) => void;
  toggleAutoFitView: () => void;
  toggleHighContrastColors: () => void;
  toggleLayers: () => void;
  triggerLocate: () => void;
  setActiveSubgraph: (idx: number) => void;

  // Computed helpers
  getActiveSubgraph: () => Subgraph | null;
  getSelectedOp: () => Operation | null;
  getSelectedTensor: () => Tensor | null;
  getSelectedLayer: () => LayerInfo | null;
}

export const useGraphStore = create<GraphState>((set, get) => ({
  graphData: null,
  graphPath: null,
  activeSubgraphIndex: 0,
  isLoading: false,
  isLayoutReady: false,
  error: null,
  selectedOpId: null,
  selectedTensorId: null,
  selectedLayerIdx: null,
  highlightedOpIds: new Set(),
  highlightedTensorIds: new Set(),
  searchQuery: '',
  opTypeFilter: [],
  showTensorsAsNodes: false,
  showConstantTensors: false,
  orthogonalEdges: false,
  edgeRoutingMode: 'dynamic-elk',
  autoFitView: true,
  highContrastColors: true,
  showLayers: true,
  locateTrigger: 0,

  setGraphData: (data, path) =>
    set({
      graphData: data,
      graphPath: path ?? null,
      activeSubgraphIndex: 0,
      isLoading: false,
      error: null,
      selectedOpId: null,
      selectedTensorId: null,
      selectedLayerIdx: null,
      highlightedOpIds: new Set(),
      highlightedTensorIds: new Set(),
      searchQuery: '',
      opTypeFilter: [],
      locateTrigger: 0,
    }),

  setLoading: (v) => set({ isLoading: v }),
  setLayoutReady: (v) => set({ isLayoutReady: v }),
  setError: (e) => set({ error: e, isLoading: false }),

  selectOp: (id) => set({ selectedOpId: id, selectedTensorId: null, selectedLayerIdx: null }),
  selectTensor: (id) => set({ selectedTensorId: id, selectedOpId: null, selectedLayerIdx: null }),

  selectLayer: (idx) => {
    if (idx === null) {
      set({ selectedLayerIdx: null, highlightedOpIds: new Set(), highlightedTensorIds: new Set() });
      return;
    }
    const sg = get().getActiveSubgraph();
    const layer = sg?.layers?.find((l) => l.idx === idx);
    const highlightedOpIds = new Set<string>();
    const highlightedTensorIds = new Set<string>();

    if (layer) {
      for (const opIdx of layer.op_idx) {
        highlightedOpIds.add(String(opIdx));
      }
      for (const tIdx of [...(layer.input_idx ?? []), ...(layer.output_idx ?? [])]) {
        highlightedTensorIds.add(String(tIdx));
      }
    }

    set({
      selectedLayerIdx: idx,
      selectedOpId: null,
      selectedTensorId: null,
      highlightedOpIds,
      highlightedTensorIds,
    });
  },

  setHighlight: (opIds, tensorIds) => set({ highlightedOpIds: opIds, highlightedTensorIds: tensorIds }),
  clearHighlight: () => set({ highlightedOpIds: new Set(), highlightedTensorIds: new Set(), selectedLayerIdx: null }),

  setSearchQuery: (q) => set({ searchQuery: q }),
  setOpTypeFilter: (types) => set({ opTypeFilter: types }),
  toggleTensorsAsNodes: () => set((state) => ({ showTensorsAsNodes: !state.showTensorsAsNodes })),
  toggleConstantTensors: () => set((state) => ({ showConstantTensors: !state.showConstantTensors })),
  toggleOrthogonalEdges: () => set((state) => ({ orthogonalEdges: !state.orthogonalEdges })),
  setEdgeRoutingMode: (mode) => set({ edgeRoutingMode: mode }),
  toggleAutoFitView: () => set((state) => ({ autoFitView: !state.autoFitView })),
  toggleHighContrastColors: () => set((state) => ({ highContrastColors: !state.highContrastColors })),
  toggleLayers: () => set((state) => ({ showLayers: !state.showLayers })),
  triggerLocate: () => set((state) => ({ locateTrigger: state.locateTrigger + 1 })),
  setActiveSubgraph: (idx) => set({ activeSubgraphIndex: idx }),

  getActiveSubgraph: () => {
    const { graphData, activeSubgraphIndex } = get();
    return graphData?.subgraphs[activeSubgraphIndex] ?? null;
  },

  getSelectedOp: () => {
    const { selectedOpId } = get();
    if (!selectedOpId) return null;
    const sg = get().getActiveSubgraph();
    return sg?.operations.find((o) => o.id === selectedOpId) ?? null;
  },

  getSelectedTensor: () => {
    const { selectedTensorId } = get();
    if (!selectedTensorId) return null;
    const sg = get().getActiveSubgraph();
    return sg?.tensors.find((t) => t.id === selectedTensorId) ?? null;
  },

  getSelectedLayer: () => {
    const { selectedLayerIdx } = get();
    if (selectedLayerIdx === null) return null;
    const sg = get().getActiveSubgraph();
    return sg?.layers?.find((l) => l.idx === selectedLayerIdx) ?? null;
  },
}));
