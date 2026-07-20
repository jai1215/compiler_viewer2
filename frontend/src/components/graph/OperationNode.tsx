import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { getOpColor, formatShape } from '../../types/graph';
import { useGraphStore } from '../../stores/graphStore';

export interface OpNodeData {
  [key: string]: unknown;
  opId: string;
  index: number;
  type: string;
  name: string;
  inputShapes: number[][];
  outputShapes: number[][];
  layerIdx?: number;
  isInput: boolean;
  isOutput: boolean;
  dimmed: boolean;
  highlighted: boolean;
  selected: boolean;
}

function OperationNode({ data }: NodeProps) {
  const d = data as OpNodeData;
  const color = getOpColor(d.type);
  const highContrastColors = useGraphStore((s) => s.highContrastColors);

  const firstInShape = d.inputShapes.find((s) => s && s.length > 0);
  const firstOutShape = d.outputShapes.find((s) => s && s.length > 0);

  let cls = 'op-node';
  if (d.selected) cls += ' op-node--selected';
  else if (d.highlighted) cls += ' op-node--highlighted';
  else if (d.dimmed) cls += ' op-node--dimmed';
  if (d.isInput) cls += ' op-node--input';
  if (d.isOutput) cls += ' op-node--output';
  if (highContrastColors) cls += ' op-node--high-contrast';

  const nodeStyle = highContrastColors
    ? {
        backgroundColor: `${color}18`,
        borderColor: color,
      }
    : undefined;

  return (
    <div className={cls} style={{ position: 'relative', ...nodeStyle }}>
      {d.isInput && <div className="op-node__io-badge op-node__io-badge--input">IN</div>}
      {d.isOutput && <div className="op-node__io-badge op-node__io-badge--output">OUT</div>}

      <Handle type="target" position={Position.Top} className="node-handle" />

      <div className="op-node__header">
        <div className="op-node__color-bar" style={{ background: color }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="op-node__index">#{d.index}</div>
            {d.layerIdx !== undefined && (
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: 600,
                  color: 'var(--accent, #3b82f6)',
                  backgroundColor: 'rgba(59, 130, 246, 0.1)',
                  padding: '1px 4px',
                  borderRadius: '3px',
                }}
                title={`Belongs to Layer #${d.layerIdx}`}
              >
                L{d.layerIdx}
              </span>
            )}
          </div>
          <div className="op-node__type" title={d.name}>{d.type}</div>
        </div>
      </div>

      {(firstInShape || firstOutShape) && (
        <div className="op-node__body">
          <div className="op-node__shapes">
            {firstInShape && (
              <span title={`Input shape: [${firstInShape.join(', ')}]`}>
                {formatShape(firstInShape)}
              </span>
            )}
            {firstInShape && firstOutShape && (
              <span className="op-node__shape-arrow">→</span>
            )}
            {firstOutShape && (
              <span title={`Output shape: [${firstOutShape.join(', ')}]`}>
                {formatShape(firstOutShape)}
              </span>
            )}
          </div>
        </div>
      )}

      <Handle type="source" position={Position.Bottom} className="node-handle" />
    </div>
  );
}

export default memo(OperationNode);
