import { MemoryStick } from 'lucide-react';

export default function MemoryPage() {
  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px', color: '#10b981' }}>
          <MemoryStick size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Memory Allocation Map</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            SRAM/DRAM memory buffer layout, lifetime analysis, and buffer reuse map.
          </p>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: '14px', fontWeight: '600', color: '#cbd5e1', marginBottom: '4px' }}>Memory Planner</div>
        <div>Buffer allocation chart, peak memory consumption, and SRAM tiling layout.</div>
      </div>
    </div>
  );
}
