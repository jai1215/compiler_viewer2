import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Layers } from 'lucide-react';

export interface LayerNodeData {
  [key: string]: unknown;
  layerIdx: number;
  opTypes: string[];
  opFusionMode?: string;
  width: number;
  height: number;
  selected?: boolean;
  dimmed?: boolean;
}

function LayerGroupNode({ data }: NodeProps) {
  const d = data as LayerNodeData;

  const hasMultipleOps = d.opTypes.length > 1;
  const badgeText = `Layer #${d.layerIdx}${hasMultipleOps ? ` (${d.opTypes.join(' + ')})` : ''}`;

  const isSelected = !!d.selected;

  return (
    <div
      className={`layer-group-node${isSelected ? ' layer-group-node--selected' : ''}`}
      style={{
        width: d.width,
        height: d.height,
        boxSizing: 'border-box',
        border: isSelected ? '2px dashed var(--accent, #3b82f6)' : '2px dashed rgba(59, 130, 246, 0.45)',
        borderRadius: '12px',
        backgroundColor: isSelected ? 'rgba(59, 130, 246, 0.09)' : 'rgba(59, 130, 246, 0.03)',
        boxShadow: isSelected ? '0 0 12px rgba(59, 130, 246, 0.35)' : 'none',
        position: 'relative',
        pointerEvents: 'auto',
        cursor: 'pointer',
        opacity: d.dimmed ? 0.3 : 1,
        transition: 'all 0.15s ease',
      }}
    >
      <div
        className="layer-group-node__header"
        style={{
          position: 'absolute',
          top: '-14px',
          left: '12px',
          backgroundColor: isSelected ? 'var(--accent, #3b82f6)' : 'var(--bg-elevated, #ffffff)',
          border: '1px solid var(--accent, #3b82f6)',
          borderRadius: '12px',
          padding: '2px 8px',
          fontSize: '11px',
          fontWeight: 600,
          color: isSelected ? '#ffffff' : 'var(--accent, #3b82f6)',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
          whiteSpace: 'nowrap',
          zIndex: 10,
          pointerEvents: 'auto',
          transition: 'all 0.15s ease',
        }}
        title={`Click to view Layer #${d.layerIdx} details (${d.opTypes.join(', ')})`}
      >
        <Layers size={11} />
        <span>{badgeText}</span>
        {d.opFusionMode && d.opFusionMode !== 'NONE' && (
          <span
            style={{
              fontSize: '9px',
              backgroundColor: isSelected ? 'rgba(255,255,255,0.25)' : 'rgba(234, 88, 12, 0.15)',
              color: isSelected ? '#ffffff' : '#ea580c',
              padding: '0 4px',
              borderRadius: '4px',
              marginLeft: '2px',
            }}
          >
            {d.opFusionMode}
          </span>
        )}
      </div>
    </div>
  );
}

export default memo(LayerGroupNode);
