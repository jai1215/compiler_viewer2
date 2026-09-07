import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { GraphPort } from './layout';
import OperationNode from './OperationNode';
import TensorNode from './TensorNode';
import './nodes.css';

function GraphNode(props: NodeProps) {
  const { data, type } = props;
  const ports = (data.ports ?? []) as GraphPort[];
  return (
    <div className="gv-node">
      {type === 'tensor' ? <TensorNode {...props} /> : <OperationNode {...props} />}
      {ports.map(p => <Handle key={p.id} id={p.id} type={p.type}
        position={p.type === 'source' ? Position.Bottom : Position.Top}
        isConnectable={false} className="gv-port" title={p.label}
        style={{ left: p.x, top: p.y, bottom: 'auto', right: 'auto', transform: 'translate(-50%, -50%)' }} />)}
    </div>
  );
}
export default memo(GraphNode);
