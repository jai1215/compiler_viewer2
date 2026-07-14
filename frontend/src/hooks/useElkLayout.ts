import { useCallback } from 'react';
import type { Node, Edge } from '@xyflow/react';
import ELK from 'elkjs/lib/elk.bundled.js';

const elk = new ELK();

const ELK_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.layered.spacing.nodeNodeBetweenLayers': '60',
  'elk.spacing.nodeNode': '100',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'LINEAR_SEGMENTS',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
};

const NODE_WIDTH = 160;
const NODE_HEIGHT = 64;

export function useElkLayout() {
  const layoutNodes = useCallback(
    async (nodes: Node[], edges: Edge[]): Promise<Node[]> => {
      const graph = {
        id: 'root',
        layoutOptions: ELK_OPTIONS,
        children: nodes.map((n) => ({
          id: n.id,
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
        })),
        edges: edges.map((e) => ({
          id: e.id,
          sources: [e.source],
          targets: [e.target],
        })),
      };

      try {
        const result = await elk.layout(graph);
        const positionMap = new Map(
          result.children?.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]) ?? []
        );

        return nodes.map((n) => ({
          ...n,
          position: positionMap.get(n.id) ?? n.position,
        }));
      } catch (err) {
        console.error('ELK layout error:', err);
        // Fallback: simple vertical layout
        return nodes.map((n, i) => ({
          ...n,
          position: { x: 0, y: i * (NODE_HEIGHT + 40) },
        }));
      }
    },
    []
  );

  return { layoutNodes };
}
