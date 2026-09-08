import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectStore } from '../stores/projectStore';
import { useGraphStore } from '../stores/graphStore';
import { api } from '../api/client';

/**
 * Add a path to the user's recent files or workspaces list in localStorage
 */
const addPathToRecent = (path: string) => {
  try {
    const lower = path.toLowerCase();
    const isFile = lower.endsWith('.json') || lower.endsWith('.pte') || lower.endsWith('.pt');
    const key = isFile ? 'recent_files' : 'recent_workspaces';
    const raw = localStorage.getItem(key);
    let list: string[] = [];
    if (raw) {
      list = JSON.parse(raw);
    }
    list = [path, ...list.filter((p) => p !== path)].slice(0, 5);
    localStorage.setItem(key, JSON.stringify(list));
  } catch (e) {
    console.error('Failed to add path to recent history', e);
  }
};

export default function UrlPathLoader() {
  const navigate = useNavigate();
  const setProject = useProjectStore((s) => s.setProject);
  const setStages = useProjectStore((s) => s.setStages);
  const setActiveStage = useProjectStore((s) => s.setActiveStage);
  const setGraphData = useGraphStore((s) => s.setGraphData);
  
  const [isLoading, setIsLoading] = useState(false);
  const [loadingPath, setLoadingPath] = useState('');
  const [error, setError] = useState<string | null>(null);
  
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    // Only run this once on mount
    if (hasLoadedRef.current) return;

    const href = window.location.href;
    const decodedHref = decodeURIComponent(href);
    
    let targetPath: string | null = null;
    
    // 1. Try standard query params (path, file, graph, workspace)
    try {
      const urlObj = new URL(href);
      targetPath = urlObj.searchParams.get('path') ||
                   urlObj.searchParams.get('file') ||
                   urlObj.searchParams.get('graph') ||
                   urlObj.searchParams.get('workspace');
    } catch (e) {
      // ignore
    }

    // 2. Try custom query parameter formats (e.g., graph=?/home/... or graph?=/home/... or graph?/home/...)
    if (!targetPath) {
      const qIdx = decodedHref.indexOf('?');
      if (qIdx !== -1) {
        let queryPart = decodedHref.substring(qIdx + 1);
        if (queryPart.startsWith('?')) {
          queryPart = queryPart.substring(1);
        }
        if (queryPart.startsWith('=')) {
          queryPart = queryPart.substring(1);
        }
        
        // Strip common parameter prefixes if present
        const prefixes = ['path=', 'file=', 'graph=', 'workspace='];
        for (const prefix of prefixes) {
          if (queryPart.toLowerCase().startsWith(prefix)) {
            queryPart = queryPart.substring(prefix.length);
            break;
          }
        }
        
        const candidate = queryPart.trim();
        if (candidate.length > 2 && (candidate.includes('/') || candidate.includes('\\'))) {
          targetPath = candidate;
        }
      }
    }

    // 3. Try custom pathname matching like /graph=/home/...
    if (!targetPath) {
      try {
        const urlObj = new URL(href);
        const pathname = decodeURIComponent(urlObj.pathname);
        if (pathname.includes('/graph=')) {
          const idx = pathname.indexOf('/graph=');
          const candidate = pathname.substring(idx + 7).trim();
          if (candidate.length > 2) {
            targetPath = candidate;
          }
        }
      } catch (e) {
        // ignore
      }
    }

    if (targetPath) {
      hasLoadedRef.current = true;
      setLoadingPath(targetPath);
      setIsLoading(true);
      setError(null);
      
      const load = async () => {
        try {
          // Open project
          const info = await api.openProject(targetPath!);
          // Code-analysis deep links work for code-only workspaces, without graph.json.
          if (window.location.pathname === '/project/analysis' || window.location.pathname === '/code') {
            setProject(info);
            const stages = await api.getStages(info.path);
            setStages(stages.stages);
            addPathToRecent(info.path);
            return;
          }
          
          // Check if it is a multi-stage project
          const stageInfo = await api.getStages(targetPath!);
          const hasStages = stageInfo.stages && Object.values(stageInfo.stages).some(Boolean);

          if (hasStages) {
            setProject(info);
            setStages(stageInfo.stages);
            const firstAvailable = Object.keys(stageInfo.stages).find(k => stageInfo.stages[k]);
            setActiveStage(firstAvailable || null);

            // Load graph data for Stage 0 or 1 if that's what we default to
            if (firstAvailable && (firstAvailable === 'stage0' || firstAvailable === 'stage1')) {
              const data = await api.getStageData(targetPath!, firstAvailable);
              setGraphData(data, `${targetPath!}/${firstAvailable}/graph.json`);
            }

            // Add to recent workspaces
            addPathToRecent(targetPath!);

            // Redirect to the stage viewer page
            const currentPath = window.location.pathname;
            if (!currentPath.startsWith('/project/viewer')) {
              navigate('/project/viewer');
            }
          } else if (!info.graph_json_path && (await api.getAnalysisLayers(info.path)).layers.length) {
            setProject(info);
            setStages(null);
            setActiveStage(null);
            addPathToRecent(info.path);
            navigate('/project/analysis');
          } else {
            // Determine path to load: if info has graph_json_path, use that. Otherwise use targetPath.
            const loadPath = info.graph_json_path || targetPath!;
            setProject({ ...info, graph_json_path: loadPath });
            setStages(null);
            setActiveStage(null);
            
            // Load graph data
            const res = await api.loadGraph(loadPath);
            setGraphData(res.data, res.path);
            
            // Add to recent files/workspaces list
            addPathToRecent(targetPath!);
            
            // Redirect to the graph view page
            const currentPath = window.location.pathname;
            if (!currentPath.startsWith('/graph')) {
              navigate('/graph');
            }
          }
        } catch (err: any) {
          console.error('Failed to auto-load path from URL:', err);
          setError(err.message || 'Failed to auto-load');
        } finally {
          setIsLoading(false);
        }
      };

      load();
    }
  }, [navigate, setProject, setGraphData]);

  if (isLoading) {
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(30, 41, 59, 0.85)', // beautiful slate color background
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        color: '#fff',
        fontFamily: 'Inter, sans-serif'
      }}>
        <div style={{
          width: 40,
          height: 40,
          border: '4px solid rgba(255,255,255,0.1)',
          borderTop: '4px solid #3b82f6',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
          marginBottom: 16
        }} />
        <style dangerouslySetInnerHTML={{__html: `
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}} />
        <div style={{ fontSize: 18, fontWeight: 600, color: '#f1f5f9' }}>Loading Graph...</div>
        <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 8, maxWidth: 500, wordBreak: 'break-all', textAlign: 'center', padding: '0 20px' }}>
          {loadingPath}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.95)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        color: '#fff',
        fontFamily: 'Inter, sans-serif',
        padding: 24,
        textAlign: 'center'
      }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>⚠</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#f87171' }}>Failed to Load Graph</div>
        <div style={{ fontSize: 14, color: '#cbd5e1', marginTop: 12, maxWidth: 600, wordBreak: 'break-all', lineHeight: 1.5 }}>
          {error}
        </div>
        <button
          onClick={() => {
            // Reset state and redirect to project home page, stripping URL query parameter
            window.location.href = '/project';
          }}
          style={{
            marginTop: 28,
            padding: '10px 24px',
            background: '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: 14,
            transition: 'background 0.2s',
            boxShadow: '0 4px 6px -1px rgba(59, 130, 246, 0.5)'
          }}
          onMouseOver={(e) => (e.currentTarget.style.background = '#2563eb')}
          onMouseOut={(e) => (e.currentTarget.style.background = '#3b82f6')}
        >
          Go to Project Page
        </button>
      </div>
    );
  }

  return null;
}
