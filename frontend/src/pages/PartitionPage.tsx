import { Divide } from 'lucide-react';

export default function PartitionPage() {
  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '8px', color: '#6366f1' }}>
          <Divide size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Partition & Op Assignment</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            NPU multi-core partition, sub-graph splitting, and operation clustering.
          </p>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: '14px', fontWeight: '600', color: '#cbd5e1', marginBottom: '4px' }}>NPU Core Partition</div>
        <div>Visualization of multi-core subgraph assignment and cross-core synchronization.</div>
      </div>
    </div>
  );
}
