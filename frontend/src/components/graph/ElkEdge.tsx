import { memo } from 'react';
import { BaseEdge, getSmoothStepPath, getBezierPath, getStraightPath, type EdgeProps } from '@xyflow/react';
import { useGraphStore } from '../../stores/graphStore';

export interface ElkRouteData {
  startPoint?: { x: number; y: number };
  endPoint?: { x: number; y: number };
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
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}: EdgeProps) {
  const edgeRoutingMode = useGraphStore((s) => s.edgeRoutingMode);
  const route = (data as Record<string, unknown>)?.elkRoute as ElkRouteData | undefined;

  let path: string;

  if (edgeRoutingMode === 'step') {
    [path] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 6,
    });
  } else if (edgeRoutingMode === 'bezier') {
    [path] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });
  } else if (edgeRoutingMode === 'straight') {
    [path] = getStraightPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
    });
  } else if (route && route.bendPoints.length > 0) {
    // Dynamic ELK mode: shift bend points dynamically as nodes move
    const origSourceX = route.startPoint?.x ?? route.bendPoints[0].x;
    const origSourceY = route.startPoint?.y ?? route.bendPoints[0].y;
    const origTargetX = route.endPoint?.x ?? route.bendPoints[route.bendPoints.length - 1].x;
    const origTargetY = route.endPoint?.y ?? route.bendPoints[route.bendPoints.length - 1].y;

    const deltaSx = sourceX - origSourceX;
    const deltaSy = sourceY - origSourceY;
    const deltaTx = targetX - origTargetX;
    const deltaTy = targetY - origTargetY;

    // Calculate cumulative segment distances along original path
    const origPath = [
      { x: origSourceX, y: origSourceY },
      ...route.bendPoints,
      { x: origTargetX, y: origTargetY },
    ];

    let totalLen = 0;
    const segmentLens: number[] = [];
    for (let i = 0; i < origPath.length - 1; i++) {
      const dx = origPath[i + 1].x - origPath[i].x;
      const dy = origPath[i + 1].y - origPath[i].y;
      const len = Math.sqrt(dx * dx + dy * dy);
      segmentLens.push(len);
      totalLen += len;
    }

    let accumLen = 0;
    const shiftedBendPoints = route.bendPoints.map((bp, i) => {
      accumLen += segmentLens[i] ?? 0;
      const t = totalLen > 0 ? Math.min(1, Math.max(0, accumLen / totalLen)) : 0.5;

      const shiftX = deltaSx * (1 - t) + deltaTx * t;
      const shiftY = deltaSy * (1 - t) + deltaTy * t;

      return {
        x: bp.x + shiftX,
        y: bp.y + shiftY,
      };
    });

    const allPoints = [
      { x: sourceX, y: sourceY },
      ...shiftedBendPoints,
      { x: targetX, y: targetY },
    ];
    path = buildRoundedPath(allPoints);
  } else {
    // Fallback: smooth step path
    [path] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 6,
    });
  }

  return <BaseEdge path={path} style={style} markerEnd={markerEnd} />;
}

export default memo(ElkEdge);
