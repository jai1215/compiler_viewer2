import { useGraphStore } from '../../stores/graphStore';
import { GitBranch, FileCode } from 'lucide-react';

export default function CompilerIRPage() {
  const graphData = useGraphStore((s) => s.graphData);
  const subgraph = graphData?.subgraphs[0];

  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(168, 85, 247, 0.1)', borderRadius: '8px', color: '#a855f7' }}>
          <GitBranch size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Compiler IR View</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            Intermediate Representation graph and layer transformations.
          </p>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '20px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '14px', fontWeight: '600' }}>
          <FileCode size={16} style={{ color: '#38bdf8' }} /> Layer Structure Overview
        </div>
        {subgraph?.layers && subgraph.layers.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {subgraph.layers.map((layer) => (
              <div key={layer.idx} style={{ background: '#1e293b', padding: '12px', borderRadius: '6px', fontSize: '13px' }}>
                <div style={{ fontWeight: '600', color: '#38bdf8', marginBottom: '4px' }}>
                  Layer {layer.idx} ({layer.op_types.join(', ')})
                </div>
                <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                  Op Indexes: [{layer.op_idx.join(', ')}] | Fusion Mode: {layer.op_fusion_mode ?? 'NONE'}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: '13px', color: '#94a3b8' }}>No layer information present in active graph JSON.</div>
        )}
      </div>
    </div>
  );
}
