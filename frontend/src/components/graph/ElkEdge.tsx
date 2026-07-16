import { memo } from 'react';
import { BaseEdge, type EdgeProps } from '@xyflow/react';

export interface ElkRouteData {
  bendPoints: Array<{ x: number; y: number }>;
}

const CORNER_RADIUS = 6;

/**
 * Builds an SVG path through the given points with rounded corners at bends.
 */
function buildRoundedPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return '';
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;

    const len1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
    const len2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);

    const r = Math.min(CORNER_RADIUS, len1 / 2, len2 / 2);

    if (r < 1 || len1 < 1 || len2 < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const beforeX = curr.x - (dx1 / len1) * r;
    const beforeY = curr.y - (dy1 / len1) * r;
    const afterX = curr.x + (dx2 / len2) * r;
    const afterY = curr.y + (dy2 / len2) * r;

    d += ` L ${beforeX} ${beforeY}`;
    d += ` Q ${curr.x} ${curr.y} ${afterX} ${afterY}`;
  }

  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;

  return d;
}

function ElkEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  markerEnd,
  data,
}: EdgeProps) {
  const route = (data as Record<string, unknown>)?.elkRoute as ElkRouteData | undefined;

  let path: string;

  if (route && route.bendPoints.length > 0) {
    const allPoints = [
      { x: sourceX, y: sourceY },
      ...route.bendPoints,
      { x: targetX, y: targetY },
    ];
    path = buildRoundedPath(allPoints);
  } else {
    // Straight line fallback
    path = `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`;
  }

  return <BaseEdge path={path} style={style} markerEnd={markerEnd} />;
}

export default memo(ElkEdge);
