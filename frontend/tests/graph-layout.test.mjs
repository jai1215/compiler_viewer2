import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildGraphNodesAndEdges } from '../src/features/graph-viewer/buildGraph.ts';
import { layoutGraph, routePath } from '../src/features/graph-viewer/layout.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
function fixture(pairs, types = {}) {
  const ids = [...new Set(pairs.flat())];
  return { id: 'test', name: 'test', inputs: [], outputs: [],
    operations: ids.map((id, index) => ({ id, index, name: id, type: types[id] ?? 'CONV2D',
      inputs: pairs.filter(p => p[1] === id).map(p => `t${p[0]}`), outputs: [`t${id}`], options: {} })),
    tensors: ids.map((id, index) => ({ id: `t${id}`, index, name: `t${id}`, shape: [1, 64, 56, 56],
      dtype: 'float32', isConstant: false, producer: id, consumers: pairs.filter(p => p[0] === id).map(p => p[1]),
      bufferIndex: 0, quantization: { scale: [], zeroPoint: [], quantizedDimension: null } })),
  };
}
function segments(route) {
  const p = [route.startPoint, ...route.bendPoints, route.endPoint];
  return p.slice(1).map((end, i) => [p[i], end]);
}
function hitsNode([a, b], node, margin = 10) {
  const left = node.position.x - margin, top = node.position.y - margin;
  const right = node.position.x + node.width + margin, bottom = node.position.y + node.height + margin;
  if (Math.abs(a.x - b.x) < 0.01) return a.x > left && a.x < right && Math.max(a.y, b.y) > top && Math.min(a.y, b.y) < bottom;
  return a.y > top && a.y < bottom && Math.max(a.x, b.x) > left && Math.min(a.x, b.x) < right;
}
function overlap([a, b], [c, d]) {
  const vertical = Math.abs(a.x - b.x) < 0.01;
  if (vertical !== (Math.abs(c.x - d.x) < 0.01)) return false;
  const fixed = vertical ? 'x' : 'y', along = vertical ? 'y' : 'x';
  return Math.abs(a[fixed] - c[fixed]) < 0.01 &&
    Math.min(Math.max(a[along], b[along]), Math.max(c[along], d[along])) -
    Math.max(Math.min(a[along], b[along]), Math.min(c[along], d[along])) > 0.1;
}
function verify(result) {
  const { nodes, edges } = result;
  const byId = new Map(nodes.map(n => [n.id, n]));
  for (let i = 0; i < nodes.length; i++) for (const b of nodes.slice(i + 1)) {
    const a = nodes[i];
    assert.ok(a.position.x + a.width <= b.position.x || b.position.x + b.width <= a.position.x ||
      a.position.y + a.height <= b.position.y || b.position.y + b.height <= a.position.y, `nodes overlap: ${a.id}, ${b.id}`);
  }
  for (const edge of edges) {
    const route = edge.data.elkRoute;
    assert.ok(route && !routePath(route).includes('NaN'), `route missing: ${edge.id}`);
    for (const [id, handle, point] of [[edge.source, edge.sourceHandle, route.startPoint], [edge.target, edge.targetHandle, route.endPoint]]) {
      const n = byId.get(id), port = n.data.ports.find(p => p.id === handle);
      assert.ok(port, `missing port: ${handle}`);
      assert.ok(Math.abs(n.position.x + port.x - point.x) < 0.01 && Math.abs(n.position.y + port.y - point.y) < 0.01, `port mismatch: ${edge.id}`);
    }
    for (const segment of segments(route)) {
      const [a, b] = segment;
      assert.ok(a.x === b.x || a.y === b.y, `non-orthogonal: ${edge.id}`);
      for (const node of nodes) if (node.id !== edge.source && node.id !== edge.target)
        assert.ok(!hitsNode(segment, node), `edge hits node clearance: ${edge.id} -> ${node.id}`);
    }
  }
  let sharedSegments = 0;
  for (let i = 0; i < edges.length; i++) for (const b of edges.slice(i + 1)) {
    for (const s of segments(edges[i].data.elkRoute)) for (const t of segments(b.data.elkRoute)) if (overlap(s, t)) sharedSegments++;
  }
  assert.equal(sharedSegments, 0, 'distinct edges must not share collinear segments');
}
const examples = {
  chain: [['0','1'], ['1','2'], ['2','3']],
  'identity skip': [['0','1'], ['1','2'], ['2','3'], ['0','3']],
  'projection skip': [['0','1'], ['1','2'], ['2','3'], ['0','4'], ['4','3']],
  'four-way concat': [['0','1'], ['0','2'], ['0','3'], ['0','4'], ['1','5'], ['2','5'], ['3','5'], ['4','5']],
  'nested skips': [['0','1'], ['1','2'], ['2','3'], ['0','3'], ['3','4'], ['4','5'], ['1','5'], ['0','6'], ['5','6']],
  'parallel inputs': [['0','1'], ['0','1'], ['0','1']],
};
for (const [name, pairs] of Object.entries(examples)) test(name, async () => {
  const { rawNodes, rawEdges } = buildGraphNodesAndEdges(fixture(pairs, { 3: 'ADD', 5: 'CONCATENATION' }));
  assert.equal(rawEdges.length, pairs.length);
  const result = await layoutGraph(rawNodes, rawEdges);
  verify(result);
  assert.deepEqual(await layoutGraph(rawNodes, rawEdges), result, 'layout must be deterministic');
});
test('output tensors consumed downstream retain their connections; model input stays visible', async () => {
  const sg = fixture([['0','1'], ['1','2']]);
  sg.outputs = ['t1'];
  sg.inputs = ['input'];
  sg.tensors.push({ ...sg.tensors[0], id: 'input', producer: null, isConstant: false, consumers: ['0'] });
  sg.operations[0].inputs = ['input'];
  for (const showTensorsAsNodes of [false, true]) {
    const { rawNodes, rawEdges } = buildGraphNodesAndEdges(sg, { showTensorsAsNodes });
    assert.ok(rawEdges.some(e => e.source === 'tensor:t1' && e.target === '2'));
    assert.ok(rawEdges.some(e => e.source === 'tensor:input' && e.target === '0'));
    verify(await layoutGraph(rawNodes, rawEdges));
  }
});
for (const stage of ['stage0', 'stage1']) test(`compiler_output/${stage}`, async () => {
  const py = spawnSync(`${root}backend/venv/Scripts/python.exe`, ['-c',
    'import sys,json,io,contextlib;sys.path.insert(0,"backend");from services.adapter import GraphAdapter;data=json.load(open(sys.argv[1],encoding="utf-8"));\nwith contextlib.redirect_stdout(io.StringIO()): result=GraphAdapter.adapt(data)\nprint(json.dumps(result))',
    `compiler_output/${stage}/graph.json`], { cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  assert.equal(py.status, 0, py.stderr);
  const sg = JSON.parse(py.stdout).subgraphs[0];
  for (const options of [{}, { showTensorsAsNodes: true }, { showTensorsAsNodes: true, showConstantTensors: true }]) {
    const { rawNodes, rawEdges } = buildGraphNodesAndEdges(sg, options);
    assert.ok(rawNodes.length > 100);
    const start = performance.now();
    verify(await layoutGraph(rawNodes, rawEdges));
    console.log(`${stage} ${JSON.stringify(options)}: ${rawNodes.length} nodes, ${rawEdges.length} edges, ${Math.round(performance.now() - start)} ms`);
  }
});
test('empty graphs and invalid endpoints', async () => {
  assert.deepEqual(await layoutGraph([], []), { nodes: [], edges: [] });
  await assert.rejects(layoutGraph([{ id: '0', position: { x: 0, y: 0 }, data: {} }], [{ id: 'e', source: '0', target: 'absent' }]), /Missing endpoint/);
});
