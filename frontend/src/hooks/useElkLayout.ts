import { useCallback } from 'react';
import type { Node, Edge } from '@xyflow/react';
import ELK from 'elkjs/lib/elk.bundled.js';
import type { OpNodeData } from '../components/graph/OperationNode';
import type { TensorNodeData } from '../components/graph/TensorNode';

const elk = new ELK();

const ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  // ── Spacing ──────────────────────────────────────────────────────
  'elk.layered.spacing.nodeNodeBetweenLayers': '80',
  'elk.spacing.nodeNode': '50',
  'elk.spacing.edgeNode': '50',
  'elk.spacing.edgeEdge': '15',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '20',
  'elk.layered.spacing.edgeNodeBetweenLayers': '40',
  // ── Crossing minimization ───────────────────────────────────────
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  // ── Node placement — BRANDES_KOEPF keeps connected nodes aligned ─
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.nodePlacement.bk.edgeStraightening': 'IMPROVE_STRAIGHTNESS',
  // ── Edge routing — ORTHOGONAL routes edges around nodes ─────────
  'elk.edgeRouting': 'ORTHOGONAL',
  // ── Thoroughness ────────────────────────────────────────────────
  'elk.layered.thoroughness': '40',
};

/* ─── Estimate node size from data ─────────────────────────────── */

const CHAR_WIDTH = 7.5;       // approx px per char at ~11px font
const CHAR_WIDTH_MONO = 6.5;  // monospace for shape text
const NODE_PADDING_X = 24;    // horizontal padding (color bar + gaps)
const NODE_MIN_WIDTH = 140;
const NODE_MAX_WIDTH = 200;   // matches CSS .op-node max-width

/** Header height (index + type text + padding + border) */
const HEADER_HEIGHT = 38;
/** Body height when shapes are present */
const BODY_HEIGHT = 28;
/** Base padding (top/bottom of node) */
const BASE_PADDING = 4;

function formatShapeStr(shape: number[]): string {
  if (!shape || shape.length === 0) return '';
  return shape.join('×');
}

function estimateNodeSize(node: Node): { width: number; height: number } {
  if (node.type === 'tensor') {
    const d = node.data as TensorNodeData;
    const nameW = (d.name?.length ?? 6) * CHAR_WIDTH + NODE_PADDING_X;
    const shapeStr = formatShapeStr(d.shape ?? []);
    const shapeW = shapeStr ? (shapeStr.length + (d.dtype?.length ?? 0) + 1) * CHAR_WIDTH_MONO + NODE_PADDING_X : 0;
    const width = Math.min(NODE_MAX_WIDTH, Math.max(NODE_MIN_WIDTH, nameW, shapeW));
    return { width, height: 56 };
  }

  // Operation node
  const d = node.data as OpNodeData;
  const typeTextW = (d.type?.length ?? 4) * CHAR_WIDTH + NODE_PADDING_X;

  // Shape row width
  const inShapes = d.inputShapes ?? [];
  const outShapes = d.outputShapes ?? [];
  const firstIn = inShapes.find((s: number[]) => s && s.length > 0);
  const firstOut = outShapes.find((s: number[]) => s && s.length > 0);
  let shapeRowW = 0;
  if (firstIn || firstOut) {
    const inStr = firstIn ? formatShapeStr(firstIn) : '';
    const outStr = firstOut ? formatShapeStr(firstOut) : '';
    const arrowLen = (firstIn && firstOut) ? 3 : 0; // " → "
    shapeRowW = (inStr.length + outStr.length + arrowLen) * CHAR_WIDTH_MONO + NODE_PADDING_X;
  }

  const width = Math.min(NODE_MAX_WIDTH, Math.max(NODE_MIN_WIDTH, typeTextW, shapeRowW));
  const hasBody = !!(firstIn || firstOut);
  const height = HEADER_HEIGHT + (hasBody ? BODY_HEIGHT : 0) + BASE_PADDING;

  return { width, height };
}

/* ─── Hook ─────────────────────────────────────────────────────── */

export interface LayoutResult {
  nodes: Node[];
  edges: Edge[];
}

export function useElkLayout() {
  const layoutNodes = useCallback(
    async (nodes: Node[], edges: Edge[]): Promise<LayoutResult> => {
      const sizeMap = new Map<string, { width: number; height: number }>();
      for (const n of nodes) {
        sizeMap.set(n.id, estimateNodeSize(n));
      }

      const graph = {
        id: 'root',
        layoutOptions: ELK_OPTIONS,
        children: nodes.map((n) => {
          const size = sizeMap.get(n.id)!;
          return {
            id: n.id,
            width: size.width,
            height: size.height,
          };
        }),
        edges: edges.map((e) => ({
          id: e.id,
          sources: [e.source],
          targets: [e.target],
        })),
      };

      try {
        const result = await elk.layout(graph);

        // ── Node positions ────────────────────────────────────────
        const positionMap = new Map(
          result.children?.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]) ?? []
        );

        const positionedNodes = nodes.map((n) => ({
          ...n,
          position: positionMap.get(n.id) ?? n.position,
        }));

        // ── Edge routes (bend points from ELK) ───────────────────
        const edgeRouteMap = new Map<string, {
          startPoint?: { x: number; y: number };
          endPoint?: { x: number; y: number };
          bendPoints: Array<{ x: number; y: number }>;
        }>();
        for (const elkEdge of (result.edges ?? []) as Array<Record<string, unknown>>) {
          const sections = elkEdge.sections as Array<{
            startPoint?: { x: number; y: number };
            endPoint?: { x: number; y: number };
            bendPoints?: Array<{ x: number; y: number }>;
          }> | undefined;
          const section = sections?.[0];
          if (section?.bendPoints && section.bendPoints.length > 0) {
            edgeRouteMap.set(elkEdge.id as string, {
              startPoint: section.startPoint ? { x: section.startPoint.x, y: section.startPoint.y } : undefined,
              endPoint: section.endPoint ? { x: section.endPoint.x, y: section.endPoint.y } : undefined,
              bendPoints: section.bendPoints.map((p: { x: number; y: number }) => ({ x: p.x, y: p.y })),
            });
          }
        }

        const routedEdges: Edge[] = edges.map((e) => {
          const route = edgeRouteMap.get(e.id);
          return {
            ...e,
            type: 'elk' as const,
            data: {
              ...(e.data as Record<string, unknown>),
              ...(route ? { elkRoute: route } : {}),
            },
          };
        });

        return { nodes: positionedNodes, edges: routedEdges };
      } catch (err) {
        console.error('ELK layout error:', err);
        // Fallback: simple vertical layout
        const fallbackNodes = nodes.map((n, i) => ({
          ...n,
          position: { x: 0, y: i * 104 },
        }));
        return { nodes: fallbackNodes, edges };
      }
    },
    []
  );

  return { layoutNodes };
}
