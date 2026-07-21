import { useGraphStore } from '../../stores/graphStore';
import { Layers, Info } from 'lucide-react';
import { formatShape } from '../../types/graph';

export default function TensorDetailPage() {
  const getSelectedTensor = useGraphStore((s) => s.getSelectedTensor);
  const tensor = getSelectedTensor();

  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px', color: '#10b981' }}>
          <Layers size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Tensor Detail</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            Detailed breakdown, buffer properties, and quantization parameters.
          </p>
        </div>
      </div>

      {tensor ? (
        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '20px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#38bdf8', marginBottom: '16px' }}>{tensor.name}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px', color: '#cbd5e1' }}>
            <div><strong>Tensor ID:</strong> {tensor.id}</div>
            <div><strong>Data Type:</strong> {tensor.dtype}</div>
            <div><strong>Shape:</strong> {formatShape(tensor.shape)}</div>
            <div><strong>Buffer Index:</strong> {tensor.bufferIndex}</div>
            <div><strong>Constant:</strong> {tensor.isConstant ? 'Yes' : 'No'}</div>
            <div><strong>Producer Op:</strong> {tensor.producer ?? 'None (Input)'}</div>
          </div>
        </div>
      ) : (
        <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
          <Info size={32} style={{ marginBottom: '8px', opacity: 0.5 }} />
          <div>No tensor selected. Select a tensor from the Tensor List or Graph view to inspect details.</div>
        </div>
      )}
    </div>
  );
}
