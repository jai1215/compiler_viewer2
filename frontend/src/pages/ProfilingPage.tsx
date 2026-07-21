import { BarChart2 } from 'lucide-react';

export default function ProfilingPage() {
  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(56, 189, 248, 0.1)', borderRadius: '8px', color: '#38bdf8' }}>
          <BarChart2 size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Profiling & Metrics</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            Per-operation execution latency, cycle counts, memory bandwidth, and FLOPs.
          </p>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: '14px', fontWeight: '600', color: '#cbd5e1', marginBottom: '4px' }}>Performance Profiler</div>
        <div>Latency breakdown per layer, bottleneck identification, and roofline analysis.</div>
      </div>
    </div>
  );
}
