import { create } from 'zustand';
import type { ProjectInfo } from '../types/graph';

interface ProjectState {
  project: ProjectInfo | null;
  isLoading: boolean;
  error: string | null;
  stages: Record<string, boolean> | null;
  activeStage: string | null;
  setProject: (p: ProjectInfo | null) => void;
  setLoading: (v: boolean) => void;
  setError: (e: string | null) => void;
  setStages: (stages: Record<string, boolean> | null) => void;
  setActiveStage: (stage: string | null) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  project: null,
  isLoading: false,
  error: null,
  stages: null,
  activeStage: null,
  setProject: (project) => set({ project, error: null }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error, isLoading: false }),
  setStages: (stages) => set({ stages }),
  setActiveStage: (activeStage) => set({ activeStage }),
}));
