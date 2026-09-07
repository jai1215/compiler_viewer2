import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs/lib/elk-api';
import type { GraphNode, GraphEdge } from './buildGraph';

export interface Point { x: number; y: number }
export interface GraphPort extends Point { id: string; type: 'source' | 'target'; label: string }
export interface ElkRouteData { startPoint: Point; endPoint: Point; bendPoints: Point[] }
export interface LayoutResult { nodes: GraphNode[]; edges: GraphEdge[] }

export const NODE_WIDTH = 210;
export const OP_HEIGHT = 76;
export const TENSOR_HEIGHT = 58;
export const EDGE_CLEARANCE = 24;
const OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.padding': '[top=32,left=32,bottom=32,right=32]',
  'elk.spacing.nodeNode': '60',
  'elk.spacing.edgeNode': String(EDGE_CLEARANCE),
  'elk.spacing.edgeEdge': '16',
  'elk.layered.spacing.nodeNodeBetweenLayers': '76',
  'elk.layered.spacing.edgeNodeBetweenLayers': '28',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.mergeEdges': 'false',
  'elk.layered.thoroughness': '20',
  'elk.randomSeed': '1',
};

/** No DOM, store, router or backend dependencies. Coordinates are the rendering contract. */
export async function layoutGraph(nodes: GraphNode[], edges: GraphEdge[]): Promise<LayoutResult> {
  if (!nodes.length) return { nodes: [], edges: [] };
  const ids = new Set(nodes.map(n => n.id));
  if (ids.size !== nodes.length) throw new Error('Duplicate graph node ID');
  if (new Set(edges.map(e => e.id)).size !== edges.length) throw new Error('Duplicate graph edge ID');
  const ports = new Map<string, GraphPort[]>(nodes.map(n => [n.id, []]));
  const routedEdges = edges.map((edge, i) => {
    if (!ids.has(edge.source) || !ids.has(edge.target)) throw new Error(`Missing endpoint for ${edge.id}`);
    // Distinct ports also preserve parallel tensors and repeated Add/Concat inputs.
    const sourceHandle = `edge:${i}:out`;
    const targetHandle = `edge:${i}:in`;
    const label = `${edge.data?.tensorName ?? edge.data?.tensorId ?? edge.id}${edge.data?.inputIndex !== undefined ? ` · input ${edge.data.inputIndex}` : ''}`;
    ports.get(edge.source)!.push({ id: sourceHandle, type: 'source', label, x: 0, y: 0 });
    ports.get(edge.target)!.push({ id: targetHandle, type: 'target', label, x: 0, y: 0 });
    return { ...edge, sourceHandle, targetHandle };
  });
  const graph: ElkNode = {
    id: 'graph-root', layoutOptions: OPTIONS,
    children: nodes.map(n => {
      const p = ports.get(n.id)!;
      const degree = Math.max(p.filter(p => p.type === 'source').length, p.filter(p => p.type === 'target').length);
      return {
        id: n.id, width: Math.max(NODE_WIDTH, (degree + 1) * 20),
        height: n.type === 'tensor' ? TENSOR_HEIGHT : OP_HEIGHT,
        layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' },
        ports: p.map(port => ({ id: port.id, width: 0, height: 0,
          layoutOptions: { 'elk.port.side': port.type === 'source' ? 'SOUTH' : 'NORTH' } })),
      };
    }),
    edges: routedEdges.map(e => ({ id: e.id, sources: [e.sourceHandle], targets: [e.targetHandle] })),
  };
  const elk = new ELK();
  {
    const result = await elk.layout(graph);
    const positions = new Map(result.children!.map(n => [n.id, n]));
    const routes = new Map(result.edges!.map(e => [e.id, e.sections?.[0]]));
    return {
      nodes: nodes.map(n => {
        const placed = positions.get(n.id)!;
        const locations = new Map(placed.ports!.map(p => [p.id, p]));
        return { ...n, position: { x: placed.x!, y: placed.y! },
          width: placed.width, height: placed.height, draggable: false,
          style: { ...n.style, width: placed.width, height: placed.height },
          data: { ...n.data, ports: ports.get(n.id)!.map(p => ({ ...p,
            x: locations.get(p.id)!.x!, y: locations.get(p.id)!.y! })) },
        };
      }),
      edges: routedEdges.map(e => {
        const route = routes.get(e.id);
        if (!route) throw new Error(`No route for ${e.id}`);
        return { ...e, type: 'elk', data: { ...e.data, elkRoute: {
          startPoint: route.startPoint, endPoint: route.endPoint, bendPoints: route.bendPoints ?? [],
        } satisfies ElkRouteData } };
      }),
    };
  }
}

/** Round locally inside the reserved corridor; never re-fit a Bezier across a skip. */
export function routePath(route: ElkRouteData, radius = 6): string {
  const points = [route.startPoint, ...route.bendPoints, route.endPoint]
    .filter((p, i, all) => i === 0 || p.x !== all[i - 1].x || p.y !== all[i - 1].y);
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const before = Math.hypot(b.x - a.x, b.y - a.y);
    const after = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(radius, before / 2, after / 2);
    path += ` L ${b.x - (b.x - a.x) * r / before} ${b.y - (b.y - a.y) * r / before}`;
    path += ` Q ${b.x} ${b.y} ${b.x + (c.x - b.x) * r / after} ${b.y + (c.y - b.y) * r / after}`;
  }
  const end = points[points.length - 1];
  return `${path} L ${end.x} ${end.y}`;
}

