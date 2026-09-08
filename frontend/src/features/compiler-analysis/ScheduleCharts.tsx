import { Fragment, useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Analysis, Context, DmaCommand, MmuEvent } from './types';
import { hex, laneKey, mmuDescription, mmuLanes, replayMmu, timeSlots } from './timeline';
import type { TimeSlot } from './timeline';
import './schedule.css';

/** A slot is a trigger boundary, not an inferred duration. Cells stack simultaneous commands. */
function BankSchedule<T extends Context>({ name, slots, banksFor, renderBar, activeSlot }: {
  name: string; slots: TimeSlot<T>[]; banksFor: (item: T) => (number | null)[];
  renderBar: (item: T, bank: number | null) => ReactNode; activeSlot?: number;
}) {
  const cells = useMemo(() => slots.map(slot => {
    const byBank = new Map<number | null, T[]>();
    slot.items.forEach(item => [...new Set(banksFor(item))].forEach(bank => {
      const list = byBank.get(bank) ?? []; list.push(item); byBank.set(bank, list);
    }));
    return byBank;
  }), [slots, banksFor]);
  const banks: (number | null)[] = Array.from({ length: 32 }, (_, i) => i);
  if (cells.some(c => c.has(null))) banks.push(null);
  return <div className="ca-schedule-scroll" role="region" aria-label={name} tabIndex={0}>
    <div className="ca-schedule-grid" style={{ gridTemplateColumns: `72px repeat(${Math.max(1, slots.length)}, minmax(285px, 1fr))` }}>
      <div className="ca-schedule-corner">BANK ↓<br />Slot →</div>
      {slots.map((s, i) => <div key={i} className={`ca-schedule-head ${activeSlot === i ? 'current' : ''}`}><b>{s.label}</b><small>{s.items.length} {name.startsWith('DMA') ? 'commands' : 'events'}</small></div>)}
      {banks.map(bank => <Fragment key={bank ?? '?'}><div className="ca-bank-label">{bank == null ? '미확정' : `BANK ${bank}`}</div>{slots.map((_, i) => <div key={i} className={`ca-schedule-cell ${activeSlot === i ? 'current' : ''}`} data-bank={bank ?? 'unknown'} data-slot={i}>{cells[i].get(bank)?.map(item => <Fragment key={item.id}>{renderBar(item, bank)}</Fragment>)}</div>)}</Fragment>)}
    </div>
  </div>;
}

export function MmuView({ data, onSelect }: { data: Analysis; onSelect: (e: MmuEvent) => void }) {
  const [eventMode, setEventMode] = useState(false);
  const [cursors, setCursors] = useState<Record<string, number>>({});
  const lanes = useMemo(() => mmuLanes(data), [data]);
  const laneSlots = useMemo(() => Object.fromEntries(lanes.map(l => [l, timeSlots(data.mmu_events.filter(e => e.phase !== 'init' && laneKey(e) === l), eventMode, true)])), [data, lanes, eventMode]);
  const snapshot = useMemo(() => replayMmu(data, cursors), [data, cursors]);
  const position = (lane: string) => {
    let count = 0, position = 0;
    laneSlots[lane].forEach((s, i) => { count += s.items.length; if (count <= (cursors[lane] ?? 0)) position = i; });
    return position;
  };
  const toggleMode = (checked: boolean) => {
    if (!checked) {
      const next = { ...cursors };
      lanes.forEach(l => {
        let count = 0;
        const stops = timeSlots(data.mmu_events.filter(e => e.phase !== 'init' && laneKey(e) === l)).map(s => count += s.items.length);
        next[l] = (cursors[l] ?? 0) === 0 ? 0 : stops.find(n => n >= cursors[l]) ?? count;
      });
      setCursors(next);
    }
    setEventMode(checked);
  };
  const bar = (e: MmuEvent, bank: number | null) => {
    const changes = e.changes.filter(c => c.bank === bank);
    const action = e.kind === 'table' ? 'TABLE UPDATE' : changes.every(c => c.enabled) ? 'ENABLE' : changes.every(c => !c.enabled) ? 'DISABLE' : 'ACCESS';
    return <button className={`ca-schedule-bar ca-mmu-${e.kind === 'table' ? 'table' : action === 'ENABLE' ? 'enable' : 'disable'}`} onClick={() => onSelect(e)}>
      <b>{e.master} · CONFIG{e.config} · {action}</b>
      <span>{mmuDescription(e, bank)}</span>
      <code>mask {hex(e.mask)} · {e.kind === 'table' ? 'packed' : 'value'} {hex(e.value)}</code>
    </button>;
  };
  return <>
    <div className="ca-panel"><div className="ca-heading"><h2>32-slot MMU Table <span>전체 master · {eventMode ? '이벤트' : 'Semaphore'} 기준</span></h2><label className="ca-check"><input type="checkbox" checked={eventMode} onChange={e => toggleMode(e.target.checked)} />이벤트 번호 기준으로 분석</label></div>
      <div className="ca-replay-controls">{lanes.map(l => { const at = position(l), slots = laneSlots[l]; return <div className="ca-lane-slider" key={l}><label htmlFor={`replay-${l}`}><b>{l.toUpperCase()}</b><span>{slots[at].label}</span></label><div><input id={`replay-${l}`} aria-label={`${l} time slot`} type="range" min="0" max={Math.max(0, slots.length - 1)} value={at} onChange={e => setCursors(c => ({ ...c, [l]: slots.slice(0, Number(e.target.value) + 1).reduce((n, s) => n + s.items.length, 0) }))} /><output>{at} / {slots.length - 1} · {cursors[l] ?? 0} events</output></div></div>; })}{!lanes.length && <label className="ca-slider">Init · 0<input aria-label="init time slot" type="range" min="0" max="0" value="0" readOnly />0 / 0</label>}</div>
      <p className="ca-muted">기본: 같은 semaphore 조건의 연속 이벤트를 한 슬롯에서 함께 적용합니다. 각 lane의 슬라이더는 독립적이며, 모든 master에 선택한 진행 상태를 반영합니다. E 허용 / D 차단 / ? 미설정.</p>
      {snapshot.conflicts.length > 0 && <div className="ca-note">선택한 lane 간 변경 순서를 확정할 수 없는 칸은 ?로 표시합니다: {snapshot.conflicts.join(', ')}</div>}
      <div className="ca-scroll"><div className="ca-mmu-tables">{Object.entries(snapshot.tables).map(([m, slots]) => <div className="ca-master-row" key={m}><code>BASE_MMU_<br />{m}</code><div className="ca-slots">{slots.map(s => <div key={s.va} data-master={m} data-va={s.va} data-bank={s.bank ?? 'unknown'} data-enabled={String(s.enabled)} className={`ca-slot ${s.enabled === true ? 'enabled' : s.enabled === false ? 'disabled' : ''} ${snapshot.changed.includes(`${m}:${s.va}`) ? 'ca-slot-changed' : ''}`}><small>VA{s.va}</small><b>{s.bank ?? '—'}</b><small>{s.enabled === null ? '?' : s.enabled ? 'E' : 'D'}</small></div>)}</div></div>)}</div></div>
    </div>
    <div className="ca-toolbar"><span className="ca-legend"><i style={{ background: '#818cf8' }} />Table update <i style={{ background: '#34d399' }} />Enable <i style={{ background: '#fb7185' }} />Disable</span><span className="ca-muted">막대에 master · CONFIG · VA/BANK 변화 · mask/value를 항상 표시합니다.</span></div>
    {lanes.map(l => {
      const thread = l.split(':')[0];
      const init = lanes.find(name => name.startsWith(`${thread}:`)) === l ? data.mmu_events.filter(e => e.thread === thread && e.phase === 'init') : [];
      const slots = [{ label: `${thread.toUpperCase()} Init · 0`, items: init }, ...laneSlots[l].slice(1)];
      return <div className="ca-panel" key={l}><h2>{l.toUpperCase()} <span>Semaphore × BANK</span></h2><p className="ca-muted">X: Init → {eventMode ? '이벤트 번호' : 'semaphore 조건'} · Y: BANK. 같은 슬롯/BANK의 변경은 세로로 쌓아 모두 표시합니다. 막대 폭은 슬롯을 나타내며 실행 소요 시간이 아닙니다.</p><BankSchedule name={`${l} MMU schedule`} slots={slots} banksFor={e => e.changes.map(c => c.bank)} renderBar={bar} activeSlot={position(l)} /></div>;
    })}
  </>;
}

export function DmaSchedules({ data, commands, onSelect }: { data: Analysis; commands: DmaCommand[]; onSelect: (c: DmaCommand) => void }) {
  const lanes = Array.from(new Set(commands.filter(c => c.phase !== 'init').map(laneKey)));
  const initialThreads = Array.from(new Set(commands.filter(c => c.phase === 'init').map(c => c.thread)));
  const groups = new Map<string, DmaCommand[]>();
  lanes.forEach(l => groups.set(l, commands.filter(c => c.phase !== 'init' && laneKey(c) === l)));
  initialThreads.forEach(thread => {
    const matching = lanes.filter(l => l.startsWith(`${thread}:`));
    const lane = matching.length === 1 ? matching[0] : `${thread}:init`;
    groups.set(lane, [...commands.filter(c => c.phase === 'init' && c.thread === thread), ...(groups.get(lane) ?? [])]);
  });
  const colorFor = (role: string) => ({ PARAM: '#c084fc', WT: '#fbbf24', IF0: '#38bdf8', IF1: '#22d3ee', OF0: '#34d399', OF1: '#a3e635' }[role.split('_')[0]] ?? '#a5b4fc');
  return <>{!commands.length && <div className="ca-panel">조건에 맞는 DMA가 없습니다.</div>}{[...groups].map(([l, items]) => {
    // Keep semaphore boundaries without a DMA as empty slots, preserving the schedule context.
    const context = data.steps.filter(s => laneKey(s) === l && !items.some(c => c.source.file === s.source.file && c.source.line === s.source.line));
    const slots = timeSlots<Context>([...items, ...context], false, true).map(s => ({ ...s, items: s.items.filter((c): c is DmaCommand => 'ddr_expression' in c) }));
    return <div className="ca-panel" key={l}><h2>DMA · {l.toUpperCase()} <span>Time slot × BANK · {items.length} commands</span></h2><p className="ca-muted">X: Init → semaphore 조건 · Y: BANK. 한 명령을 한 막대로 표시합니다. 같은 BANK/slot 명령은 모두 쌓아 표시하며, 읽기는 DDR 원본, 쓰기는 DDR 목적지 주소를 표시합니다.</p><BankSchedule name={`DMA ${l} schedule`} slots={slots} banksFor={c => [c.bank]} renderBar={c => <button className="ca-schedule-bar ca-dma-bar" style={{ '--bar-color': colorFor(c.role) } as CSSProperties} onClick={() => onSelect(c)}>
      <b>{c.role} · {c.direction} {c.mapping_status !== 'annotated_va' ? '⚠' : ''}</b>
      <span>{c.direction === 'TCM → DDR' ? 'DDR 목적지' : 'DDR 원본'}: <code>{c.ddr_expression}</code></span>
      <span>{c.master} · VA{c.va ?? '?'} · {c.bytes?.toLocaleString() ?? '?'} B · {c.shape.join(' × ')}</span>
      <code>완료 lsema[{c.completion.id ?? '?'}] {hex(c.completion.mask)}</code>
    </button>} /></div>;
  })}</>;
}
