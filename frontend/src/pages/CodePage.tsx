import { Code2 } from 'lucide-react';

export default function CodePage() {
  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(168, 85, 247, 0.1)', borderRadius: '8px', color: '#a855f7' }}>
          <Code2 size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Generated Code</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            Compiler-generated C/C++ kernel code and target ISA assembly.
          </p>
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: '14px', fontWeight: '600', color: '#cbd5e1', marginBottom: '4px' }}>Kernel Code Inspector</div>
        <div>Generated operator source code, vector instructions, and NPU intrinsic calls.</div>
      </div>
    </div>
  );
}
