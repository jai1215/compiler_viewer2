import { Handle, Position, type NodeProps } from '@xyflow/react';
import { formatShape } from '../../types/graph';

export interface TensorNodeData {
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

  let cls = 'tensor-node';
  if (d.selected) cls += ' tensor-node--selected';
  else if (d.highlighted) cls += ' tensor-node--highlighted';
  else if (d.dimmed) cls += ' tensor-node--dimmed';
  if (d.isConstant) cls += ' tensor-node--constant';

  return (
    <div className={cls} style={{ position: 'relative' }}>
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
