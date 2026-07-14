import { JsonView, allExpanded, defaultStyles } from 'react-json-view-lite';
import 'react-json-view-lite/dist/index.css';
import type { Tensor } from '../../types/graph';
import { useGraphStore } from '../../stores/graphStore';
import { formatShape } from '../../types/graph';
import { useNavigate } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';

interface Props {
  tensor: Tensor;
  tab: 'info' | 'json';
}

export default function TensorDetail({ tensor, tab }: Props) {
  const subgraph = useGraphStore((s) => s.getActiveSubgraph());
  const selectOp = useGraphStore((s) => s.selectOp);
  const navigate = useNavigate();

  const getOp = (id: string) => subgraph?.operations.find((o) => o.id === id);

  if (tab === 'json') {
    return (
      <div className="json-viewer-wrap">
        <JsonView
          data={tensor}
          shouldExpandNode={allExpanded}
          style={defaultStyles}
        />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', wordBreak: 'break-all' }}>
          {tensor.name || tensor.id}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
          {tensor.id}
        </div>
      </div>

      {/* Navigate to graph */}
      <button
        className="btn btn--sm btn--secondary"
        style={{ marginBottom: 16, width: '100%' }}
        onClick={() => {
          navigate('/graph');
          setTimeout(() => {
            useGraphStore.getState().selectTensor(tensor.id);
            useGraphStore.getState().triggerLocate();
          }, 100);
        }}
      >
        <ExternalLink size={12} />
        Locate in Graph
      </button>

      {/* Basic Info */}
      <div className="info-section">
        <div className="info-section__title">Tensor</div>
        <div className="info-row">
          <div className="info-row__label">Index</div>
          <div className="info-row__value info-row__value--muted">#{tensor.index}</div>
        </div>
        <div className="info-row">
          <div className="info-row__label">Shape</div>
          <div className="info-row__value info-row__value--accent">
            [{formatShape(tensor.shape)}]
          </div>
        </div>
        <div className="info-row">
          <div className="info-row__label">Dtype</div>
          <div className="info-row__value">{tensor.dtype}</div>
        </div>
        <div className="info-row">
          <div className="info-row__label">Buffer</div>
          <div className="info-row__value info-row__value--muted">#{tensor.bufferIndex}</div>
        </div>
        <div className="info-row">
          <div className="info-row__label">Constant</div>
          <div className="info-row__value" style={{ color: tensor.isConstant ? 'var(--warning)' : 'var(--success)' }}>
            {tensor.isConstant ? 'Yes (Weight/Bias)' : 'No (Activation)'}
          </div>
        </div>
        {tensor.isVariable && (
          <div className="info-row">
            <div className="info-row__label">Variable</div>
            <div className="info-row__value" style={{ color: 'var(--info)' }}>Yes</div>
          </div>
        )}
      </div>

      {/* Producer */}
      <div className="info-section">
        <div className="info-section__title">Producer</div>
        {tensor.producer ? (
          <button
            className="op-chip"
            onClick={() => selectOp(tensor.producer!)}
          >
            {getOp(tensor.producer)?.type ?? tensor.producer}
            <span style={{ color: 'var(--text-muted)' }}>#{getOp(tensor.producer)?.index ?? ''}</span>
          </button>
        ) : (
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Graph Input</span>
        )}
      </div>

      {/* Consumers */}
      <div className="info-section">
        <div className="info-section__title">Consumers ({tensor.consumers.length})</div>
        {tensor.consumers.length === 0 ? (
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Graph Output</span>
        ) : (
          tensor.consumers.map((cid) => {
            const op = getOp(cid);
            return (
              <button key={cid} className="op-chip" onClick={() => selectOp(cid)}>
                {op?.type ?? cid}
                <span style={{ color: 'var(--text-muted)' }}>#{op?.index ?? ''}</span>
              </button>
            );
          })
        )}
      </div>

      {/* Quantization */}
      {(tensor.quantization?.scale?.length > 0 || tensor.quantization?.zeroPoint?.length > 0) && (
        <div className="info-section">
          <div className="info-section__title">Quantization</div>
          <div className="info-row">
            <div className="info-row__label">Scale</div>
            <div className="info-row__value info-row__value--muted" style={{ fontSize: 10 }}>
              [{tensor.quantization.scale.slice(0, 4).map((v) => v.toFixed(6)).join(', ')}
              {tensor.quantization.scale.length > 4 ? ` … (${tensor.quantization.scale.length})` : ''}]
            </div>
          </div>
          <div className="info-row">
            <div className="info-row__label">Zero Point</div>
            <div className="info-row__value info-row__value--muted" style={{ fontSize: 10 }}>
              [{tensor.quantization.zeroPoint.slice(0, 4).join(', ')}
              {tensor.quantization.zeroPoint.length > 4 ? ` … (${tensor.quantization.zeroPoint.length})` : ''}]
            </div>
          </div>
          {tensor.quantization.quantizedDimension !== null && (
            <div className="info-row">
              <div className="info-row__label">Quant Dim</div>
              <div className="info-row__value">{tensor.quantization.quantizedDimension}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
