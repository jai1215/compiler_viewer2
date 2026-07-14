import { create } from 'zustand';
import type { GraphData, Subgraph, Operation, Tensor } from '../types/graph';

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

  // Highlight (upstream/downstream)
  highlightedOpIds: Set<string>;
  highlightedTensorIds: Set<string>;

  // Search / filter
  searchQuery: string;
  opTypeFilter: string[];
  showTensorsAsNodes: boolean;
  showConstantTensors: boolean;
  orthogonalEdges: boolean;
  autoFitView: boolean;
  highContrastColors: boolean;
  locateTrigger: number;

  // Actions
  setGraphData: (data: GraphData | null, path?: string) => void;
  setLoading: (v: boolean) => void;
  setLayoutReady: (v: boolean) => void;
  setError: (e: string | null) => void;
  selectOp: (id: string | null) => void;
  selectTensor: (id: string | null) => void;
  setHighlight: (opIds: Set<string>, tensorIds: Set<string>) => void;
  clearHighlight: () => void;
  setSearchQuery: (q: string) => void;
  setOpTypeFilter: (types: string[]) => void;
  toggleTensorsAsNodes: () => void;
  toggleConstantTensors: () => void;
  toggleOrthogonalEdges: () => void;
  toggleAutoFitView: () => void;
  toggleHighContrastColors: () => void;
  triggerLocate: () => void;
  setActiveSubgraph: (idx: number) => void;

  // Computed helpers
  getActiveSubgraph: () => Subgraph | null;
  getSelectedOp: () => Operation | null;
  getSelectedTensor: () => Tensor | null;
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
  highlightedOpIds: new Set(),
  highlightedTensorIds: new Set(),
  searchQuery: '',
  opTypeFilter: [],
  showTensorsAsNodes: false,
  showConstantTensors: false,
  orthogonalEdges: false,
  autoFitView: true,
  highContrastColors: false,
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
      highlightedOpIds: new Set(),
      highlightedTensorIds: new Set(),
      searchQuery: '',
      opTypeFilter: [],
      locateTrigger: 0,
    }),

  setLoading: (v) => set({ isLoading: v }),
  setLayoutReady: (v) => set({ isLayoutReady: v }),
  setError: (e) => set({ error: e, isLoading: false }),

  selectOp: (id) => set({ selectedOpId: id, selectedTensorId: null }),
  selectTensor: (id) => set({ selectedTensorId: id, selectedOpId: null }),

  setHighlight: (opIds, tensorIds) => set({ highlightedOpIds: opIds, highlightedTensorIds: tensorIds }),
  clearHighlight: () => set({ highlightedOpIds: new Set(), highlightedTensorIds: new Set() }),

  setSearchQuery: (q) => set({ searchQuery: q }),
  setOpTypeFilter: (types) => set({ opTypeFilter: types }),
  toggleTensorsAsNodes: () => set((state) => ({ showTensorsAsNodes: !state.showTensorsAsNodes })),
  toggleConstantTensors: () => set((state) => ({ showConstantTensors: !state.showConstantTensors })),
  toggleOrthogonalEdges: () => set((state) => ({ orthogonalEdges: !state.orthogonalEdges })),
  toggleAutoFitView: () => set((state) => ({ autoFitView: !state.autoFitView })),
  toggleHighContrastColors: () => set((state) => ({ highContrastColors: !state.highContrastColors })),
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
}));
