import { useState, useMemo } from 'react';
import { useGraphStore } from '../../stores/graphStore';
import TensorDetail from '../../components/detail/TensorDetail';
import { formatShape } from '../../types/graph';
import { Search, X } from 'lucide-react';

export default function TensorPage() {
  const subgraph = useGraphStore((s) => s.getActiveSubgraph());
  const selectedTensorId = useGraphStore((s) => s.selectedTensorId);
  const selectTensor = useGraphStore((s) => s.selectTensor);

  const [search, setSearch] = useState('');
  const [dtypeFilter, setDtypeFilter] = useState('');
  const [constantFilter, setConstantFilter] = useState<'all' | 'constant' | 'activation'>('all');

  const tensors = subgraph?.tensors ?? [];

  const dtypes = useMemo(
    () => [...new Set(tensors.map((t) => t.dtype))].sort(),
    [tensors]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return tensors.filter((t) => {
      if (q && !t.name.toLowerCase().includes(q) && !t.id.includes(q) && !t.shape.join('').includes(q))
        return false;
      if (dtypeFilter && t.dtype !== dtypeFilter) return false;
      if (constantFilter === 'constant' && !t.isConstant) return false;
      if (constantFilter === 'activation' && t.isConstant) return false;
      return true;
    });
  }, [tensors, search, dtypeFilter, constantFilter]);

  const selectedTensor = filtered.find((t) => t.id === selectedTensorId) ?? filtered[0] ?? null;

  if (!subgraph) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 32, opacity: 0.3 }}>⬡</div>
        <div>No graph loaded. Open a workspace first.</div>
      </div>
    );
  }

  return (
    <div className="tensor-page">
      {/* List panel */}
      <div className="tensor-list-panel">
        <div className="tensor-list-panel__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Search size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <input
              type="text"
              className="search-input"
              placeholder="Name, shape, id…"
              value={search}
              style={{ width: '100%' }}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0 }}>
                <X size={12} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {/* Dtype filter */}
            <select
              style={{
                background: 'var(--bg-base)',
                border: '1px solid var(--border)',
                borderRadius: 4,
                color: 'var(--text-secondary)',
                fontSize: 11,
                padding: '3px 6px',
              }}
              value={dtypeFilter}
              onChange={(e) => setDtypeFilter(e.target.value)}
            >
              <option value="">All dtypes</option>
              {dtypes.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            {/* Constant filter */}
            <select
              style={{
                background: 'var(--bg-base)',
                border: '1px solid var(--border)',
                borderRadius: 4,
                color: 'var(--text-secondary)',
                fontSize: 11,
                padding: '3px 6px',
              }}
              value={constantFilter}
              onChange={(e) => setConstantFilter(e.target.value as typeof constantFilter)}
            >
              <option value="all">All tensors</option>
              <option value="activation">Activations</option>
              <option value="constant">Constants (W/B)</option>
            </select>
          </div>

          <div className="tensor-list__count">
            {filtered.length} / {tensors.length} tensors
          </div>
        </div>

        <div className="tensor-list-scroll">
          {filtered.map((t) => (
            <div
              key={t.id}
              className={`tensor-list-item${t.id === selectedTensor?.id ? ' tensor-list-item--active' : ''}`}
              onClick={() => selectTensor(t.id)}
            >
              <div className="tensor-list-item__name" title={t.name || t.id}>
                {t.name || t.id}
              </div>
              <div className="tensor-list-item__meta">
                <span>#{t.index}</span>
                <span>[{formatShape(t.shape)}]</span>
                <span className="tensor-dtype-badge">{t.dtype}</span>
                {t.isConstant && <span className="tensor-const-badge">CONST</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detail panel */}
      <div className="tensor-detail-panel">
        {selectedTensor ? (
          <TensorDetail tensor={selectedTensor} tab="info" />
        ) : (
          <div className="tensor-detail-panel__empty">
            Select a tensor from the list
          </div>
        )}
      </div>
    </div>
  );
}
