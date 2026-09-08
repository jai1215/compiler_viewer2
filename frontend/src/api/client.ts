import type { GraphData, ProjectInfo } from '../types/graph';
import type { Analysis, LayerIndex } from '../features/compiler-analysis/types';

const BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(BASE + url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getAnalysisLayers(path: string, signal?: AbortSignal): Promise<{ layers: LayerIndex[] }> {
    return request(`/compiler-analysis/layers?path=${encodeURIComponent(path)}`, { signal });
  },

  getLayerAnalysis(path: string, layer: number, signal?: AbortSignal): Promise<Analysis> {
    return request(`/compiler-analysis/layer?path=${encodeURIComponent(path)}&layer=${layer}`, { signal });
  },

  health(): Promise<{ status: string }> {
    return request('/health');
  },

  openProject(path: string): Promise<ProjectInfo> {
    return request('/project/open', {
      method: 'POST',
      body: JSON.stringify({ path }),
    });
  },

  loadGraph(path: string): Promise<{ data: GraphData; path: string; validationErrors: string[] }> {
    return request('/graph/load', {
      method: 'POST',
      body: JSON.stringify({ path }),
    });
  },

  listJsonFiles(dirPath: string): Promise<{ files: string[] }> {
    return request(`/project/list-json?dir_path=${encodeURIComponent(dirPath)}`);
  },

  getStages(path: string): Promise<{ stages: Record<string, boolean> }> {
    return request(`/project/stages?path=${encodeURIComponent(path)}`);
  },

  getStageData(path: string, stage: string): Promise<any> {
    return request(`/project/stage-data?path=${encodeURIComponent(path)}&stage=${stage}`);
  },

  getCodeTree(path: string): Promise<{ ds: any[]; ss: any[] }> {
    return request(`/project/code-tree?path=${encodeURIComponent(path)}`);
  },

  getCodeContent(path: string, relPath: string): Promise<{ rel_path: string; name: string; content: string }> {
    return request(`/project/code-content?path=${encodeURIComponent(path)}&rel_path=${encodeURIComponent(relPath)}`);
  },
};
