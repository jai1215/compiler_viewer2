import { create } from 'zustand';
import type { ProjectInfo } from '../types/graph';

interface ProjectState {
  project: ProjectInfo | null;
  isLoading: boolean;
  error: string | null;
  setProject: (p: ProjectInfo | null) => void;
  setLoading: (v: boolean) => void;
  setError: (e: string | null) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  project: null,
  isLoading: false,
  error: null,
  setProject: (project) => set({ project, error: null }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error, isLoading: false }),
}));
