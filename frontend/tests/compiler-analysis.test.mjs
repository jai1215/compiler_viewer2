import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { timeSlots, replayMmu, mmuLanes } from '../src/features/compiler-analysis/timeline.ts';

function event(id, sema, bank = 10, kind = 'access', enabled = false, lane = 'tm') {
  return { id, thread: lane === 'ss' ? 'ss' : 'ds', block: lane, phase: 'schedule',
    source: { file: `${lane}.cpp`, line: id, text: '' }, time_id: 100 - id,
    semaphores: [{ register: lane, op: '>=', value: sema }], master: 'TM_rw2', kind,
    changes: [{ va: 0, bank, enabled }], mask: 1, value: 0, config: kind === 'table' ? 0 : 7 };
}
function fixture(events) {
  return { mmu_events: events, blocks: [], steps: events, entrypoints: [],
    initial_tables: { TM_rw2: Array.from({ length: 32 }, (_, va) => ({ va, bank: va + 10, enabled: true })) } };
}

test('one semaphore checkpoint batches consecutive events, including repeated threshold 20', () => {
  const events = [event(1, 3), event(2, 20), event(3, 20)];
  const slots = timeSlots(events, false, true);
  assert.equal(slots.length, 3);
  assert.equal(slots[0].label, 'Init · 0');
  assert.deepEqual(slots[2].items.map(x => x.id), [2, 3]);
  assert.equal(timeSlots(events, true, true).length, 4);
});

test('ring mask reused after another condition stays a separate occurrence', () => {
  const slots = timeSlots([event(1, 1), event(2, 2), event(3, 1)]);
  assert.equal(slots.length, 3);
});

test('GCE/CFC second condition prevents premature grouping', () => {
  const a = event(1, 3), b = event(2, 3);
  a.semaphores.push({ register: 'ce1', op: '>=', value: 2 });
  b.semaphores.push({ register: 'ce1', op: '>=', value: 4 });
  assert.equal(timeSlots([a, b]).length, 2);
});

test('replay keeps source order and supports independent lane cursors without modifying init', () => {
  const a = event(1, 3, 18, 'table'), b = event(2, 3, 18, 'access');
  const c = event(3, 1, 10, 'access', false, 'ss'); c.changes[0].va = 1;
  const data = fixture([a, b, c]);
  const first = replayMmu(data, { 'ds:tm': 1 });
  assert.deepEqual(first.tables.TM_rw2[0], { va: 0, bank: 18, enabled: true });
  const both = replayMmu(data, { 'ds:tm': 2, 'ss:ss': 1 });
  assert.equal(both.tables.TM_rw2[0].enabled, false);
  assert.equal(both.tables.TM_rw2[1].enabled, false);
  assert.deepEqual(data.initial_tables.TM_rw2[0], { va: 0, bank: 10, enabled: true });
});

test('cross-lane conflicting updates become unknown instead of a guessed last writer', () => {
  const data = fixture([event(1, 1, 12, 'table'), event(2, 1, 19, 'table', true, 'ss')]);
  const s = replayMmu(data, { 'ds:tm': 1, 'ss:ss': 1 });
  assert.equal(s.tables.TM_rw2[0].bank, null);
  assert.equal(s.tables.TM_rw2[0].enabled, true);
  assert.deepEqual(s.conflicts, ['TM_rw2 VA0 bank']);
});

test('empty SS and init-only threads still have a slider lane', () => {
  const data = fixture([]); data.entrypoints = [{ thread: 'ds' }, { thread: 'ss' }];
  assert.deepEqual(mmuLanes(data), ['ss:ss', 'ds:init']);
  assert.equal(timeSlots([], false, true).length, 1);
});

test('real Layer0 groups two TM changes at semaphore 20 and retains 32 slots for all masters', () => {
  const corpus = JSON.parse(readFileSync(new URL('../../artifacts/compiler-analysis/all-layers.json', import.meta.url), 'utf8'));
  const layer = corpus.layers.find(l => l.layer === 0);
  const events = layer.mmu_events.filter(e => e.block === 'tm');
  const slots = timeSlots(events, false, true);
  assert.equal(events.length, 10);
  assert.equal(slots.length, 10); // init + nine distinct semaphore checkpoints
  assert.equal(slots.at(-1).items.length, 2);
  const final = replayMmu(layer, { 'ds:tm': 10 });
  assert.equal(Object.keys(final.tables).length, 4);
  assert.ok(Object.values(final.tables).every(t => t.length === 32));
  assert.ok(final.tables.TM_rw2.slice(0, 10).every(s => s.enabled === false));
});
