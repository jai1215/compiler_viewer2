import { useState } from 'react';
import { useGraphStore } from '../../stores/graphStore';
import { Search, Filter } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function GraphSearchPage() {
  const graphData = useGraphStore((s) => s.graphData);
  const selectOp = useGraphStore((s) => s.selectOp);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const subgraph = graphData?.subgraphs[0];
  const matchingOps = subgraph?.operations.filter((op) =>
    op.name.toLowerCase().includes(query.toLowerCase()) ||
    op.type.toLowerCase().includes(query.toLowerCase()) ||
    op.id.includes(query)
  ) ?? [];

  return (
    <div style={{ padding: '24px', color: '#f8fafc', height: '100%', overflowY: 'auto' }}>
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ padding: '10px', background: 'rgba(56, 189, 248, 0.1)', borderRadius: '8px', color: '#38bdf8' }}>
          <Search size={24} />
        </div>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: '700', margin: 0 }}>Graph Pattern Search</h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '4px 0 0 0' }}>
            Advanced node & pattern search across the loaded graph.
          </p>
        </div>
      </div>

      <div style={{ marginBottom: '20px', display: 'flex', gap: '12px' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by op name, type, or ID..."
            style={{
              width: '100%',
              padding: '10px 12px 10px 36px',
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: '6px',
              color: '#f8fafc',
              fontSize: '13px',
            }}
          />
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '16px' }}>
        <div style={{ fontSize: '13px', fontWeight: '600', color: '#94a3b8', marginBottom: '12px' }}>
          Search Results ({matchingOps.length})
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {matchingOps.map((op) => (
            <div
              key={op.id}
              onClick={() => {
                selectOp(op.id);
                navigate('/graph');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: '#1e293b',
                borderRadius: '6px',
                cursor: 'pointer',
                transition: 'background 150ms ease',
              }}
            >
              <div>
                <span style={{ fontWeight: '600', color: '#38bdf8', marginRight: '8px' }}>[{op.id}]</span>
                <span style={{ color: '#f8fafc' }}>{op.name}</span>
              </div>
              <span style={{ fontSize: '11px', background: '#334155', padding: '2px 8px', borderRadius: '4px', color: '#cbd5e1' }}>
                {op.type}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
