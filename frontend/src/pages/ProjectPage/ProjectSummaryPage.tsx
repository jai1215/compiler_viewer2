import { useGraphStore } from '../../stores/graphStore';
import { useProjectStore } from '../../stores/projectStore';
import { FolderOpen, GitBranch, Layers, Cpu, CheckCircle2 } from 'lucide-react';

export default function ProjectSummaryPage() {
  const project = useProjectStore((s) => s.project);
  const graphData = useGraphStore((s) => s.graphData);
  const subgraph = graphData?.subgraphs[0];

  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(56, 189, 248, 0.1)', borderRadius: '8px', color: '#38bdf8' }}>
          <FolderOpen size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Project Summary</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            Overview and metadata for the active workspace and loaded model.
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '32px' }}>
        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '6px' }}>Model Format</div>
          <div style={{ fontSize: '16px', fontWeight: '600', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu size={16} /> {graphData?.model.format ?? 'N/A'}
          </div>
        </div>

        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '6px' }}>Total Operations</div>
          <div style={{ fontSize: '16px', fontWeight: '600', color: '#a855f7', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <GitBranch size={16} /> {subgraph?.operations.length ?? 0} ops
          </div>
        </div>

        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '6px' }}>Total Tensors</div>
          <div style={{ fontSize: '16px', fontWeight: '600', color: '#10b981', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={16} /> {subgraph?.tensors.length ?? 0} tensors
          </div>
        </div>

        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '6px' }}>Compiler Layers</div>
          <div style={{ fontSize: '16px', fontWeight: '600', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={16} /> {subgraph?.layers?.length ?? 0} layers
          </div>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '20px' }}>
        <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px' }}>Workspace Info</h3>
        <div style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: '1.8' }}>
          <div><strong>Workspace Name:</strong> {project?.name ?? 'Default Workspace'}</div>
          <div><strong>Path:</strong> <code style={{ background: '#1e293b', padding: '2px 6px', borderRadius: '4px' }}>{project?.path ?? 'None'}</code></div>
          <div><strong>Graph JSON:</strong> <code style={{ background: '#1e293b', padding: '2px 6px', borderRadius: '4px' }}>{project?.graph_json_path ?? 'None'}</code></div>
        </div>
      </div>
    </div>
  );
}
