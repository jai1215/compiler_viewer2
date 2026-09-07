import { layoutGraph } from '../features/graph-viewer/layout';
export type { LayoutResult } from '../features/graph-viewer/layout';
/** Compatibility entry point. Prefer the standalone graph-viewer module. */
export function useElkLayout() { return { layoutNodes: layoutGraph }; }
