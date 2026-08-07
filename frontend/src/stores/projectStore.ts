import { create } from 'zustand';
import type { ProjectInfo } from '../types/graph';

interface ProjectState {
  project: ProjectInfo | null;
  isLoading: boolean;
  error: string | null;
  stages: Record<string, boolean> | null;
  activeStage: string | null;
  activeLayer: number;
  setProject: (p: ProjectInfo | null) => void;
  setLoading: (v: boolean) => void;
  setError: (e: string | null) => void;
  setStages: (stages: Record<string, boolean> | null) => void;
  setActiveStage: (stage: string | null) => void;
  setActiveLayer: (layer: number) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  project: null,
  isLoading: false,
  error: null,
  stages: null,
  activeStage: null,
  activeLayer: 0,
  setProject: (project) => set({ project, error: null }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error, isLoading: false }),
  setStages: (stages) => set({ stages }),
  setActiveStage: (activeStage) => set({ activeStage }),
  setActiveLayer: (activeLayer) => set({ activeLayer }),
}));
