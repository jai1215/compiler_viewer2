import { memo } from 'react';
import { BaseEdge, type EdgeProps } from '@xyflow/react';
import { routePath, type ElkRouteData } from './layout';

function RoutedEdge({ id, style, markerEnd, data }: EdgeProps) {
  const route = data?.elkRoute as ElkRouteData | undefined;
  if (!route) return null;
  return <BaseEdge id={id} path={routePath(route, data?.squareCorners ? 0 : 6)}
    style={style} markerEnd={markerEnd} interactionWidth={12} />;
}
export default memo(RoutedEdge);
