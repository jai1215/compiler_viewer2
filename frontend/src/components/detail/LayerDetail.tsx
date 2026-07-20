import type { LayerInfo } from '../../types/graph';
import { useGraphStore } from '../../stores/graphStore';
import { JsonView, allExpanded, defaultStyles } from 'react-json-view-lite';
import 'react-json-view-lite/dist/index.css';
import { Layers, Cpu, CornerDownRight } from 'lucide-react';

interface Props {
  layer: LayerInfo;
  tab: 'info' | 'json';
}

export default function LayerDetail({ layer, tab }: Props) {
  const subgraph = useGraphStore((s) => s.getActiveSubgraph());
  const selectOp = useGraphStore((s) => s.selectOp);
  const selectLayer = useGraphStore((s) => s.selectLayer);

  if (tab === 'json') {
    return (
      <div className="json-view-container">
        <JsonView data={layer} shouldExpandNode={allExpanded} style={defaultStyles} />
      </div>
    );
  }

  // Look up operations belonging to this layer
  const memberOps = (subgraph?.operations ?? []).filter((o) => layer.op_idx.includes(o.index));
  const inputTensors = (subgraph?.tensors ?? []).filter((t) => (layer.input_idx ?? []).includes(t.index));
  const outputTensors = (subgraph?.tensors ?? []).filter((t) => (layer.output_idx ?? []).includes(t.index));

  return (
    <div className="detail-panel__body" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Layer Header Card */}
      <div
        style={{
          border: '1px solid var(--accent, #3b82f6)',
          borderRadius: '8px',
          padding: '12px',
          background: 'rgba(59, 130, 246, 0.06)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
          <Layers size={18} style={{ color: 'var(--accent, #3b82f6)' }} />
          <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>
            Layer #{layer.idx}
          </span>
          {layer.op_fusion_mode && layer.op_fusion_mode !== 'NONE' && (
            <span
              style={{
                fontSize: '10px',
                fontWeight: 600,
                backgroundColor: 'rgba(234, 88, 12, 0.15)',
                color: '#ea580c',
                padding: '2px 6px',
                borderRadius: '4px',
                marginLeft: 'auto',
              }}
            >
              FUSED: {layer.op_fusion_mode}
            </span>
          )}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
          {layer.op_types.join(' + ') || 'Empty Layer'}
        </div>
      </div>

      {/* Attributes Table */}
      <div className="detail-section">
        <h4 className="detail-section__title">Layer Properties</h4>
        <table className="detail-table">
          <tbody>
            <tr>
              <td>Op Count</td>
              <td>{layer.op_idx.length} op(s)</td>
            </tr>
            <tr>
              <td>Op Fusion Mode</td>
              <td>{layer.op_fusion_mode || 'NONE'}</td>
            </tr>
            {layer.prev_tcm_fusion && (
              <tr>
                <td>Prev TCM Fusion</td>
                <td>{layer.prev_tcm_fusion}</td>
              </tr>
            )}
            {layer.next_tcm_fusion && (
              <tr>
                <td>Next TCM Fusion</td>
                <td>{layer.next_tcm_fusion}</td>
              </tr>
            )}
            {layer.c_axis !== undefined && (
              <tr>
                <td>Channel Axis</td>
                <td>{layer.c_axis}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Member Operations */}
      <div className="detail-section">
        <h4 className="detail-section__title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Cpu size={14} /> Member Operations ({memberOps.length})
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {memberOps.map((op) => (
            <div
              key={op.id}
              onClick={() => selectOp(op.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                background: 'var(--bg-elevated)',
                cursor: 'pointer',
                transition: 'background 0.15s ease',
              }}
              className="hover-card"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>#{op.index}</span>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>{op.type}</span>
              </div>
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{op.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Connected Layers */}
      {((layer.prev_layer_idx && layer.prev_layer_idx.length > 0) || (layer.next_layer_idx && layer.next_layer_idx.length > 0)) && (
        <div className="detail-section">
          <h4 className="detail-section__title">Connected Layers</h4>
          {layer.prev_layer_idx && layer.prev_layer_idx.length > 0 && (
            <div style={{ marginBottom: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Previous Layers:</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {layer.prev_layer_idx.map((pIdx) => (
                  <button
                    key={pIdx}
                    className="btn btn--sm btn--ghost"
                    onClick={() => selectLayer(pIdx)}
                    style={{ fontSize: '11px', padding: '2px 8px' }}
                  >
                    Layer #{pIdx}
                  </button>
                ))}
              </div>
            </div>
          )}
          {layer.next_layer_idx && layer.next_layer_idx.length > 0 && (
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Next Layers:</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {layer.next_layer_idx.map((nIdx) => (
                  <button
                    key={nIdx}
                    className="btn btn--sm btn--ghost"
                    onClick={() => selectLayer(nIdx)}
                    style={{ fontSize: '11px', padding: '2px 8px' }}
                  >
                    Layer #{nIdx}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Input / Output Tensors */}
      {(inputTensors.length > 0 || outputTensors.length > 0) && (
        <div className="detail-section">
          <h4 className="detail-section__title">Layer Tensors</h4>
          {inputTensors.length > 0 && (
            <div style={{ marginBottom: '8px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Inputs:</div>
              {inputTensors.map((t) => (
                <div key={t.id} style={{ fontSize: '11px', padding: '2px 0', color: 'var(--text-secondary)' }}>
                  <CornerDownRight size={10} style={{ display: 'inline', marginRight: 4 }} />
                  <strong>tensor #{t.index}</strong> ({t.name}) [{t.shape.join('×')}]
                </div>
              ))}
            </div>
          )}
          {outputTensors.length > 0 && (
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Outputs:</div>
              {outputTensors.map((t) => (
                <div key={t.id} style={{ fontSize: '11px', padding: '2px 0', color: 'var(--text-secondary)' }}>
                  <CornerDownRight size={10} style={{ display: 'inline', marginRight: 4 }} />
                  <strong>tensor #{t.index}</strong> ({t.name}) [{t.shape.join('×')}]
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
