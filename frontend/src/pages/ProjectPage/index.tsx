import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { useProjectStore } from '../../stores/projectStore';
import { useGraphStore } from '../../stores/graphStore';
import { FolderOpen, FileJson, ArrowRight, Loader2, Cpu, X, History } from 'lucide-react';

const SAMPLE_PATHS = [
  // JSON samples
  { label: 'ResNet-50 JSON', path: 'c:/project/graph_viewer/samples/resnet50/graph.json', icon: '📄' },
  { label: 'MobileNet V1 JSON', path: 'c:/project/graph_viewer/samples/mobilenet/mobilenet_v1_1.0_224_quant.json', icon: '📄' },
  { label: 'MobileNet V2 JSON', path: 'c:/project/graph_viewer/samples/mobilenet/mobilenet_v2_1.0_224.json', icon: '📄' },
  { label: 'MobileBERT JSON', path: 'c:/project/graph_viewer/samples/mobilebert/mobilebert.json', icon: '📄' },
  // ExecuTorch samples
  { label: 'ExecuTorch MobileNet (sample)', path: 'c:/project/graph_viewer/samples/executorch/mobilenet_v2.pte', icon: '⚡' },
  { label: 'ExecuTorch Graph JSON (converted)', path: 'c:/project/graph_viewer/samples/executorch/graph.json', icon: '⚡' },
  // Workspace directories
  { label: 'ResNet-50 (workspace)', path: 'c:/project/graph_viewer/samples/resnet50', icon: '📁' },
  { label: 'MobileNet (workspace)', path: 'c:/project/graph_viewer/samples/mobilenet', icon: '📁' },
  { label: 'MobileBERT (workspace)', path: 'c:/project/graph_viewer/samples/mobilebert', icon: '📁' },
];

export default function ProjectPage() {
  const navigate = useNavigate();
  const setProject = useProjectStore((s) => s.setProject);
  const setStages = useProjectStore((s) => s.setStages);
  const setActiveStage = useProjectStore((s) => s.setActiveStage);
  const setGraphData = useGraphStore((s) => s.setGraphData);
  const setGraphLoading = useGraphStore((s) => s.setLoading);

  const [workspacePath, setWorkspacePath] = useState('');
  const [jsonPath, setJsonPath] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [recentWorkspaces, setRecentWorkspaces] = useState<string[]>([]);
  const [recentFiles, setRecentFiles] = useState<string[]>([]);

  useEffect(() => {
    try {
      const ws = localStorage.getItem('recent_workspaces');
      if (ws) setRecentWorkspaces(JSON.parse(ws));
      const fl = localStorage.getItem('recent_files');
      if (fl) setRecentFiles(JSON.parse(fl));
    } catch (e) {
      console.error('Failed to load recent paths', e);
    }
  }, []);

  const addRecentWorkspace = (path: string) => {
    setRecentWorkspaces((prev) => {
      const filtered = prev.filter((p) => p !== path);
      const next = [path, ...filtered].slice(0, 5);
      localStorage.setItem('recent_workspaces', JSON.stringify(next));
      return next;
    });
  };

  const addRecentFile = (path: string) => {
    setRecentFiles((prev) => {
      const filtered = prev.filter((p) => p !== path);
      const next = [path, ...filtered].slice(0, 5);
      localStorage.setItem('recent_files', JSON.stringify(next));
      return next;
    });
  };

  const removeRecentWorkspace = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentWorkspaces((prev) => {
      const next = prev.filter((p) => p !== path);
      localStorage.setItem('recent_workspaces', JSON.stringify(next));
      return next;
    });
  };

  const removeRecentFile = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentFiles((prev) => {
      const next = prev.filter((p) => p !== path);
      localStorage.setItem('recent_files', JSON.stringify(next));
      return next;
    });
  };

  const handleOpenWorkspace = async (targetPath?: string) => {
    const path = (targetPath ?? workspacePath).trim();
    if (!path) return;
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const info = await api.openProject(path);
      
      // Check if it is a multi-stage project
      const stageInfo = await api.getStages(path);
      const hasStages = stageInfo.stages && Object.values(stageInfo.stages).some(Boolean);

      if (hasStages) {
        setProject(info);
        setStages(stageInfo.stages);
        const firstAvailable = Object.keys(stageInfo.stages).find(k => stageInfo.stages[k]);
        setActiveStage(firstAvailable || null);
        addRecentWorkspace(path);

        if (firstAvailable && (firstAvailable === 'stage0' || firstAvailable === 'stage1')) {
          setGraphLoading(true);
          const data = await api.getStageData(path, firstAvailable);
          setGraphData(data, `${path}/${firstAvailable}/graph.json`);
          setGraphLoading(false);
        }
        
        setSuccess(`Opened multi-stage project: ${info.name}. Redirecting to Stage Viewer…`);
        setTimeout(() => navigate('/project/viewer'), 600);
      } else {
        setProject(info);
        setStages(null);
        setActiveStage(null);
        addRecentWorkspace(path);

        if (info.graph_json_path) {
          setGraphLoading(true);
          const res = await api.loadGraph(info.graph_json_path);
          setGraphData(res.data, res.path);
          const format = res.data.model?.format ?? '';
          const formatBadge = format ? ` [${format}]` : '';
          setSuccess(`Opened workspace: ${info.name}${formatBadge}. Graph loaded (${res.data.subgraphs[0]?.operations.length ?? 0} ops).`);
          setTimeout(() => navigate('/graph'), 600);
        } else if ((await api.getAnalysisLayers(info.path)).layers.length) {
          navigate('/project/analysis');
        } else {
          setSuccess(`Workspace opened: ${info.name}. No graph file found – enter the path below.`);
        }
      }
    } catch (e: unknown) {
      setError((e as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadJson = async (targetPath?: string) => {
    const path = (targetPath ?? jsonPath).trim();
    if (!path) return;
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      // Open project first
      const info = await api.openProject(path);
      setProject({ ...info, graph_json_path: path });
      addRecentFile(path);

      // Load graph
      setGraphLoading(true);
      const res = await api.loadGraph(path);
      setGraphData(res.data, res.path);
      setGraphLoading(false);

      const opCount = res.data.subgraphs[0]?.operations.length ?? 0;
      const format = res.data.model?.format ?? '';
      const formatBadge = format ? ` [${format}]` : '';
      setSuccess(`Graph loaded${formatBadge}: ${opCount} operations.`);
      setTimeout(() => navigate('/graph'), 600);
    } catch (e: unknown) {
      setGraphLoading(false);
      setError((e as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="project-page">
      <div className="project-card">
        <h1 className="project-card__title">Open Workspace</h1>
        <p className="project-card__subtitle">
          Enter a shared workspace directory or a direct path to a <code>graph.json</code> file.
        </p>

        {/* Workspace directory */}
        <div className="input-group">
          <label className="input-group__label" htmlFor="workspace-path">
            <FolderOpen size={12} style={{ display: 'inline', marginRight: 4 }} />
            Workspace Directory
          </label>
          <input
            id="workspace-path"
            type="text"
            className="path-input"
            placeholder="/shared/workspace/user_a/project_x"
            value={workspacePath}
            onChange={(e) => setWorkspacePath(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleOpenWorkspace()}
          />
        </div>

        {/* Recent Workspaces */}
        {recentWorkspaces.length > 0 && (
          <div className="recent-paths">
            <div className="recent-paths__title">
              <History size={10} style={{ marginRight: 4 }} />
              Recent Workspaces
            </div>
            <div className="recent-paths__list">
              {recentWorkspaces.map((path) => (
                <div
                  key={path}
                  className="recent-paths__item"
                  onClick={() => {
                    setWorkspacePath(path);
                    handleOpenWorkspace(path);
                  }}
                  title="Click to open this workspace"
                >
                  <span className="recent-paths__path">{path}</span>
                  <button
                    className="recent-paths__delete-btn"
                    onClick={(e) => removeRecentWorkspace(path, e)}
                    title="Remove from history"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="project-actions">
          <button
            className="btn btn--primary"
            onClick={() => handleOpenWorkspace()}
            disabled={isLoading || !workspacePath.trim()}
          >
            {isLoading ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <FolderOpen size={14} />}
            Open Workspace
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '20px 0 16px', color: 'var(--text-muted)', fontSize: 11 }}>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          OR
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        </div>

        {/* Direct file path: JSON / PTE / PT */}
        <div className="input-group">
          <label className="input-group__label" htmlFor="json-path">
            <FileJson size={12} style={{ display: 'inline', marginRight: 4 }} />
            Model File Path
          </label>
          <input
            id="json-path"
            type="text"
            className="path-input"
            placeholder="path/to/graph.json  |  model.pte  |  model.pt"
            value={jsonPath}
            onChange={(e) => setJsonPath(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLoadJson()}
          />
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, display: 'flex', gap: 8 }}>
            <span style={{ background: 'var(--bg-hover)', borderRadius: 4, padding: '1px 6px' }}>📄 .json</span>
            <span style={{ background: 'var(--bg-hover)', borderRadius: 4, padding: '1px 6px' }}>⚡ .pte (ExecuTorch)</span>
            <span style={{ background: 'var(--bg-hover)', borderRadius: 4, padding: '1px 6px' }}>🔥 .pt (PyTorch)</span>
          </div>
        </div>

        {/* Recent Files */}
        {recentFiles.length > 0 && (
          <div className="recent-paths">
            <div className="recent-paths__title">
              <History size={10} style={{ marginRight: 4 }} />
              Recent Files
            </div>
            <div className="recent-paths__list">
              {recentFiles.map((path) => (
                <div
                  key={path}
                  className="recent-paths__item"
                  onClick={() => {
                    setJsonPath(path);
                    handleLoadJson(path);
                  }}
                  title="Click to load this file"
                >
                  <span className="recent-paths__path">{path}</span>
                  <button
                    className="recent-paths__delete-btn"
                    onClick={(e) => removeRecentFile(path, e)}
                    title="Remove from history"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="project-actions">
          <button
            className="btn btn--secondary"
            onClick={() => handleLoadJson()}
            disabled={isLoading || !jsonPath.trim()}
          >
            {isLoading ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Cpu size={14} />}
            Load Model File
          </button>
        </div>

        {/* Messages */}
        {error && <div className="project-error">⚠ {error}</div>}
        {success && (
          <div className="project-success">
            ✓ {success}
            <ArrowRight size={12} style={{ display: 'inline', marginLeft: 4 }} />
            Redirecting to Graph…
          </div>
        )}

        {/* Sample hint */}
        <div className="sample-hint">
          <div className="sample-hint__title">Sample Data</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
            Click to fill the path. Supports <code>.json</code>, <code>.pte</code>, <code>.pt</code>.
          </div>
          {SAMPLE_PATHS.map((s) => (
            <div key={s.path}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>{s.icon}</span> {s.label}
              </div>
              <div
                className="sample-hint__path"
                onClick={() => {
                  const ext = s.path.split('.').pop()?.toLowerCase() ?? '';
                  if (ext === 'json' || ext === 'pte' || ext === 'pt') setJsonPath(s.path);
                  else setWorkspacePath(s.path);
                }}
                title="Click to use this path"
              >
                {s.path}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
