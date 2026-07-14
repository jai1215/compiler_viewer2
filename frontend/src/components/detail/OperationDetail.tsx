import { JsonView, allExpanded, defaultStyles } from 'react-json-view-lite';
import 'react-json-view-lite/dist/index.css';
import type { Operation } from '../../types/graph';
import { useGraphStore } from '../../stores/graphStore';
import { formatShape, getOpColor } from '../../types/graph';
import { ArrowRight, Zap } from 'lucide-react';

interface Props {
  op: Operation;
  tab: 'info' | 'json';
}

export default function OperationDetail({ op, tab }: Props) {
  const subgraph = useGraphStore((s) => s.getActiveSubgraph());
  const selectTensor = useGraphStore((s) => s.selectTensor);
  const setHighlight = useGraphStore((s) => s.setHighlight);
  const clearHighlight = useGraphStore((s) => s.clearHighlight);

  const color = getOpColor(op.type);

  const getTensor = (id: string) =>
    subgraph?.tensors.find((t) => t.id === id);

  const computeUpstream = (opId: string): { opIds: Set<string>; tensorIds: Set<string> } => {
    const opIds = new Set<string>();
    const tensorIds = new Set<string>();
    if (!subgraph) return { opIds, tensorIds };

    const tensorById = new Map(subgraph.tensors.map((t) => [t.id, t]));
    const queue = [opId];
    while (queue.length) {
      const curId = queue.pop()!;
      const op = subgraph.operations.find((o) => o.id === curId);
      if (!op) continue;
      opIds.add(curId);
      for (const tid of op.inputs) {
        tensorIds.add(tid);
        const t = tensorById.get(tid);
        if (t?.producer) {
          queue.push(t.producer);
        }
      }
    }
    return { opIds, tensorIds };
  };

  const computeDownstream = (opId: string): { opIds: Set<string>; tensorIds: Set<string> } => {
    const opIds = new Set<string>();
    const tensorIds = new Set<string>();
    if (!subgraph) return { opIds, tensorIds };

    const queue = [opId];
    while (queue.length) {
      const curId = queue.pop()!;
      const op = subgraph.operations.find((o) => o.id === curId);
      if (!op) continue;
      opIds.add(curId);
      for (const tid of op.outputs) {
        tensorIds.add(tid);
        const t = subgraph.tensors.find((t) => t.id === tid);
        if (t) {
          for (const cid of t.consumers) {
            queue.push(cid);
          }
        }
      }
    }
    return { opIds, tensorIds };
  };

  if (tab === 'json') {
    return (
      <div className="json-viewer-wrap">
        <JsonView
          data={op}
          shouldExpandNode={allExpanded}
          style={{
            ...defaultStyles,
            container: 'json-container',
          }}
        />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <div style={{
          width: 4, height: 36, borderRadius: 2,
          background: color, flexShrink: 0,
        }} />
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc' }}>
            {op.type}
          </div>
          <div style={{ fontSize: 11, color: '#cbd5e1', fontFamily: 'var(--font-mono)' }}>
            #{op.index} · {op.id}
          </div>
        </div>
      </div>

      {/* Highlight controls */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
        <button
          className="btn btn--sm btn--secondary"
          onClick={() => {
            const { opIds, tensorIds } = computeUpstream(op.id);
            setHighlight(opIds, tensorIds);
          }}
        >
          ↑ Upstream
        </button>
        <button
          className="btn btn--sm btn--secondary"
          onClick={() => {
            const { opIds, tensorIds } = computeDownstream(op.id);
            setHighlight(opIds, tensorIds);
          }}
        >
          ↓ Downstream
        </button>
        <button
          className="btn btn--sm btn--ghost"
          onClick={clearHighlight}
        >
          Clear
        </button>
      </div>

      {/* Basic Info */}
      <div className="info-section">
        <div className="info-section__title">Operation</div>
        <div className="info-row">
          <div className="info-row__label">Name</div>
          <div className="info-row__value">{op.name}</div>
        </div>
        <div className="info-row">
          <div className="info-row__label">Type</div>
          <div className="info-row__value" style={{ color }}>
            {op.type}
          </div>
        </div>
        <div className="info-row">
          <div className="info-row__label">Index</div>
          <div className="info-row__value info-row__value--muted">#{op.index}</div>
        </div>
      </div>

      {/* Inputs */}
      <div className="info-section">
        <div className="info-section__title">Inputs ({op.inputs.length})</div>
        {op.inputs.map((tid) => {
          const t = getTensor(tid);
          return (
            <button
              key={tid}
              className="tensor-chip"
              onClick={() => selectTensor(tid)}
              title={t ? `${t.name} [${t.shape.join('×')}] ${t.dtype}` : tid}
            >
              {t ? (
                <>
                  <span>{t.name || tid}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    [{formatShape(t.shape)}]
                  </span>
                  {t.isConstant && <span style={{ color: 'var(--warning)', fontSize: 9 }}>W</span>}
                </>
              ) : tid}
            </button>
          );
        })}
      </div>

      {/* Outputs */}
      <div className="info-section">
        <div className="info-section__title">
          <span>Outputs ({op.outputs.length})</span>
          <ArrowRight size={10} style={{ display: 'inline', margin: '0 4px' }} />
        </div>
        {op.outputs.map((tid) => {
          const t = getTensor(tid);
          return (
            <button
              key={tid}
              className="tensor-chip"
              onClick={() => selectTensor(tid)}
              title={t ? `${t.name} [${t.shape.join('×')}] ${t.dtype}` : tid}
            >
              {t ? (
                <>
                  <span>{t.name || tid}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    [{formatShape(t.shape)}]
                  </span>
                </>
              ) : tid}
            </button>
          );
        })}
      </div>

      {/* Options */}
      {op.options && typeof op.options === 'object' && Object.keys(op.options).length > 0 && (
        <div className="info-section">
          <div className="info-section__title">
            <Zap size={10} style={{ display: 'inline', marginRight: 4 }} />
            Options
          </div>
          {Object.entries(op.options).map(([k, v]) => (
            <div className="info-row" key={k}>
              <div className="info-row__label">{k}</div>
              <div className="info-row__value info-row__value--accent">
                {String(v)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
