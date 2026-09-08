import type { Analysis, Context, MmuEvent, Slot } from './types';

export const hex = (value: number | null | undefined) => value == null ? '?' : `0x${value.toString(16)}`;
export const laneKey = (item: Context) => `${item.thread}:${item.block}`;
export const semaphoreLabel = (item: Context) => item.phase === 'init' ? 'Init · 0' : item.semaphores.map(s =>
  s.op === 'mask_all' ? `${s.register} & ${hex(s.value)}` : `${s.register} ≥ ${s.value ?? '?'}`).join(' AND ') || '조건 없음';
const signature = (item: Context) => JSON.stringify(item.semaphores);

export interface TimeSlot<T extends Context> { label: string; items: T[] }

/** Keep adjacent equal conditions together, but preserve later reuse of ring masks. */
export function timeSlots<T extends Context>(items: T[], eventMode = false, includeInit = false): TimeSlot<T>[] {
  const init = items.filter(e => e.phase === 'init');
  const runtime = items.filter(e => e.phase !== 'init').sort((a, b) => a.source.file.localeCompare(b.source.file) || a.source.line - b.source.line);
  const slots: TimeSlot<T>[] = includeInit || init.length ? [{ label: 'Init · 0', items: init }] : [];
  let previous: T | undefined;
  runtime.forEach((item, index) => {
    if (!eventMode && previous && signature(previous) === signature(item)) slots.at(-1)!.items.push(item);
    else slots.push({ label: eventMode ? `Event ${index + 1} · ${semaphoreLabel(item)}` : semaphoreLabel(item), items: [item] });
    previous = item;
  });
  return slots;
}

export function mmuLanes(data: Analysis) {
  const lanes = Array.from(new Set([
    ...data.blocks.filter(b => b.used).map(b => `${b.thread}:${b.name}`),
    ...data.steps.map(laneKey),
    ...data.mmu_events.filter(e => e.phase !== 'init').map(laneKey),
    ...data.entrypoints.filter(e => e.thread === 'ss').map(() => 'ss:ss'),
  ]));
  data.entrypoints.forEach(e => { if (!lanes.some(l => l.startsWith(`${e.thread}:`))) lanes.push(`${e.thread}:init`); });
  return lanes;
}

/** Compose lane-local checkpoints without inventing a last writer between lanes. */
export function replayMmu(data: Analysis, cursors: Record<string, number>) {
  const tables = structuredClone(data.initial_tables);
  const writes = new Map<string, Map<string, { bank?: number | null; enabled?: boolean | null }>>();
  for (const lane of mmuLanes(data)) {
    const events = timeSlots(data.mmu_events.filter(e => e.phase !== 'init' && laneKey(e) === lane), true).flatMap(s => s.items);
    for (const event of events.slice(0, cursors[lane] ?? 0)) {
      tables[event.master] ??= Array.from({ length: 32 }, (_, va) => ({ va, bank: null, enabled: null }));
      for (const change of event.changes) {
        const key = `${event.master}:${change.va}`;
        if (!writes.has(key)) writes.set(key, new Map());
        const value = writes.get(key)!.get(lane) ?? {};
        if (event.kind === 'table') value.bank = change.bank;
        else value.enabled = change.enabled;
        writes.get(key)!.set(lane, value);
      }
    }
  }
  const conflicts: string[] = [], changed: string[] = [];
  Object.entries(tables).forEach(([master, slots]) => slots.forEach(slot => {
    const key = `${master}:${slot.va}`, values = writes.get(key);
    if (!values) return;
    changed.push(key);
    (['bank', 'enabled'] as const).forEach(field => {
      const candidates = [...values.values()].filter(v => field in v).map(v => v[field]);
      if (!candidates.length) return;
      const value = candidates.every(v => v === candidates[0]) ? candidates[0] : null;
      if (!candidates.every(v => v === candidates[0])) conflicts.push(`${master} VA${slot.va} ${field}`);
      if (field === 'bank') slot.bank = value as Slot['bank'];
      else slot.enabled = value as Slot['enabled'];
    });
  }));
  return { tables, conflicts, changed };
}

export function mmuDescription(event: MmuEvent, bank: number | null) {
  const changes = event.changes.filter(c => c.bank === bank);
  return changes.map(c => event.kind === 'table'
    ? `VA${c.va}: BANK ${c.previous_bank ?? '?'} → ${c.bank ?? '?'}`
    : `VA${c.va}: ${c.previous_enabled == null ? '?' : c.previous_enabled ? 'Enable' : 'Disable'} → ${c.enabled ? 'Enable' : 'Disable'}`).join(' · ');
}
