import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { useProjectStore } from '../../stores/projectStore';
import { useGraphStore } from '../../stores/graphStore';
import { FolderOpen, FileJson, ArrowRight, Loader2 } from 'lucide-react';

const SAMPLE_PATHS = [
  { label: 'ResNet-50 (samples)', path: 'c:/project/graph_viewer/samples/resnet50' },
  { label: 'ResNet-50 JSON', path: 'c:/project/graph_viewer/samples/resnet50/graph.json' },
  { label: 'MobileNet (samples)', path: 'c:/project/graph_viewer/samples/mobilenet' },
  { label: 'MobileNet V1 JSON', path: 'c:/project/graph_viewer/samples/mobilenet/mobilenet_v1_1.0_224_quant.json' },
  { label: 'MobileNet V2 JSON', path: 'c:/project/graph_viewer/samples/mobilenet/mobilenet_v2_1.0_224.json' },
  { label: 'MobileBERT (Transformer)', path: 'c:/project/graph_viewer/samples/mobilebert' },
  { label: 'MobileBERT JSON', path: 'c:/project/graph_viewer/samples/mobilebert/mobilebert.json' },
];

export default function ProjectPage() {
  const navigate = useNavigate();
  const setProject = useProjectStore((s) => s.setProject);
  const setGraphData = useGraphStore((s) => s.setGraphData);
  const setGraphLoading = useGraphStore((s) => s.setLoading);

  const [workspacePath, setWorkspacePath] = useState('');
  const [jsonPath, setJsonPath] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleOpenWorkspace = async () => {
    const path = workspacePath.trim();
    if (!path) return;
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const info = await api.openProject(path);
      setProject(info);

      if (info.graph_json_path) {
        setGraphLoading(true);
        const res = await api.loadGraph(info.graph_json_path);
        setGraphData(res.data, res.path);
        setSuccess(`Opened workspace: ${info.name}. Graph loaded (${res.data.subgraphs[0]?.operations.length ?? 0} ops).`);
        setTimeout(() => navigate('/graph'), 600);
      } else {
        setSuccess(`Workspace opened: ${info.name}. No graph.json found – enter the JSON path below.`);
      }
    } catch (e: unknown) {
      setError((e as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadJson = async () => {
    const path = jsonPath.trim();
    if (!path) return;
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      // Open project first
      const info = await api.openProject(path);
      setProject({ ...info, graph_json_path: path });

      // Load graph
      setGraphLoading(true);
      const res = await api.loadGraph(path);
      setGraphData(res.data, res.path);
      setGraphLoading(false); // clear loading state

      const opCount = res.data.subgraphs[0]?.operations.length ?? 0;
      setSuccess(`Graph loaded: ${opCount} operations.`);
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
        <div className="project-actions">
          <button
            className="btn btn--primary"
            onClick={handleOpenWorkspace}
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

        {/* Direct JSON path */}
        <div className="input-group">
          <label className="input-group__label" htmlFor="json-path">
            <FileJson size={12} style={{ display: 'inline', marginRight: 4 }} />
            graph.json Path
          </label>
          <input
            id="json-path"
            type="text"
            className="path-input"
            placeholder="/shared/workspace/user_a/project_x/viewer/graph.json"
            value={jsonPath}
            onChange={(e) => setJsonPath(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLoadJson()}
          />
        </div>
        <div className="project-actions">
          <button
            className="btn btn--secondary"
            onClick={handleLoadJson}
            disabled={isLoading || !jsonPath.trim()}
          >
            {isLoading ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <FileJson size={14} />}
            Load Graph JSON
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
            Use these paths to try sample models:
          </div>
          {SAMPLE_PATHS.map((s) => (
            <div key={s.path}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>{s.label}</div>
              <div
                className="sample-hint__path"
                onClick={() => {
                  if (s.path.endsWith('.json')) setJsonPath(s.path);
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
