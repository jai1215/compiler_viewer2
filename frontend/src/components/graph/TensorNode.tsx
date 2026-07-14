import { Handle, Position, type NodeProps } from '@xyflow/react';
import { formatShape } from '../../types/graph';
import { useGraphStore } from '../../stores/graphStore';

export interface TensorNodeData {
  [key: string]: unknown;
  tensorId: string;
  name: string;
  shape: number[];
  dtype: string;
  isConstant: boolean;
  dimmed: boolean;
  highlighted: boolean;
  selected: boolean;
}

export default function TensorNode({ data }: NodeProps) {
  const d = data as TensorNodeData;
  const highContrastColors = useGraphStore((s) => s.highContrastColors);

  let cls = 'tensor-node';
  if (d.selected) cls += ' tensor-node--selected';
  else if (d.highlighted) cls += ' tensor-node--highlighted';
  else if (d.dimmed) cls += ' tensor-node--dimmed';
  if (d.isConstant) cls += ' tensor-node--constant';
  if (highContrastColors) cls += ' tensor-node--high-contrast';

  const nodeStyle = highContrastColors
    ? {
        backgroundColor: '#ecfdf5',
        borderColor: '#10b981',
      }
    : undefined;

  return (
    <div className={cls} style={{ position: 'relative', ...nodeStyle }}>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />

      <div className="tensor-node__content">
        <div className="tensor-node__name" title={d.name}>{d.name}</div>
        <div className="tensor-node__shape" title={`Shape: [${d.shape.join(', ')}]`}>
          {formatShape(d.shape)} <span style={{ opacity: 0.6 }}>{d.dtype}</span>
        </div>
      </div>
    </div>
  );
}
