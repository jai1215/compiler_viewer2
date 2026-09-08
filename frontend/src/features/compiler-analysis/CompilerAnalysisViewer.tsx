import { useState } from 'react';
import { MmuView, DmaSchedules } from './ScheduleCharts';
import type { Analysis, Context, DmaCommand, MmuEvent, Source } from './types';
import './analysis.css';

const hex = (n: number | null | undefined) => n == null ? '미확정' : `0x${n.toString(16)}`;
const condition = (c: Context) => c.phase === 'init' ? 'Time slot 0' : c.semaphores.map(s => s.op === 'mask_all' ? `${s.register} & ${hex(s.value)} = ${hex(s.value)}` : `${s.register} ≥ ${s.value ?? '?'}`).join(' AND ');
export function CompilerAnalysisViewer({ data, onSource }: { data: Analysis; onSource?: (source: Source) => void }) {
  const [tab, setTab] = useState('overview');
  const [selected, setSelected] = useState<MmuEvent | DmaCommand | null>(null);
  const [dmaFilter, setDmaFilter] = useState('');
  const [gprs, setGprs] = useState<Record<string, string>>({});
  const commands = data.dma_commands.filter(c => `${c.role} ${c.master} ${c.block} ${c.direction}`.toLowerCase().includes(dmaFilter.toLowerCase()));
  const sourceButton = (s: Source) => <button className="ca-source" onClick={() => onSource?.(s)} title={s.text}>{s.file}:{s.line}</button>;
  const selectEvent = (e: MmuEvent | DmaCommand) => setSelected(e);
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `layer${data.layer}-analysis.json`; a.click(); URL.revokeObjectURL(url);
  };
  return <section className="ca-viewer">
    <div className="ca-heading"><div><div className="ca-eyebrow">GENERATED FIRMWARE / STATIC RECONSTRUCTION</div><h1>Layer {data.layer} <span>동작 분석</span></h1><p>DS · SS 실행 구조와 메모리 제어를 소스 코드에서 복원합니다.</p></div><button onClick={download}>JSON 내보내기 ↓</button></div>
    <div className="ca-stats">{[['Subblocks', data.counts.blocks], ['MMU masters', data.counts.masters], ['MMU events', data.counts.mmu_events], ['DMA commands', data.counts.dma_commands], ['Schedule steps', data.counts.steps]].map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
    <nav className="ca-tabs" aria-label="분석 보기">{[['overview', 'DDR Base'], ['mmu', 'MMU · BANK / Semaphore'], ['dma', 'DMA · 전송 그래프'], ['diagnostics', `분석 근거 · ${data.warnings.length}`]].map(([key, label]) => <button key={key} aria-selected={tab === key} onClick={() => { setTab(key); setSelected(null); }}>{label}</button>)}</nav>

    {tab === 'overview' && <>
      <div className="ca-panel"><h2>DDR Base</h2><p className="ca-muted">DDR 주소 = 런타임 GPR × 4 + Layer base + command offset. GPR 값은 정적 소스에서 확정할 수 없습니다.</p><div className="ca-scroll"><table><thead><tr><th>이름</th><th>소스 표현식</th><th>상수값</th><th>근거</th></tr></thead><tbody>{data.bases.map(b => <tr key={b.name}><td><code>{b.name}</code></td><td>{b.expression}</td><td>{hex(b.value)}</td><td>{sourceButton(b.source)}</td></tr>)}</tbody></table></div></div>
    </>}

    {tab === 'mmu' && <MmuView data={data} onSelect={selectEvent} />}

    {tab === 'dma' && <>
      <div className="ca-toolbar"><input aria-label="DMA 필터" placeholder="Role, master, subblock, 방향 검색…" value={dmaFilter} onChange={e => setDmaFilter(e.target.value)} /><span>{commands.length} / {data.dma_commands.length} commands</span></div>
      <div className="ca-note">DDR read → TCM write / TCM read → DDR write. BANK는 주석의 master/VA를 해당 lane MMU table에서 조회한 후보입니다. ⚠는 주소 VA와 주석 VA 불일치입니다. Shape는 텐서 전체 모양이며, 각 DMA의 전송량은 별도입니다. 주소·stride 단위는 generator profile 기준이며 미확정 값은 그대로 보존합니다.</div>
      <DmaSchedules data={data} commands={commands} onSelect={selectEvent} />
      <div className="ca-panel"><h2>DMA 완료 → SS MMU 연결</h2><p className="ca-muted">동일 semaphore index와 겹치는 bit를 연결한 후보입니다. Ring에서 bit가 재사용될 수 있으므로 단일 실행의 확정 순서는 아닙니다. SS mask가 여러 bit이면 모두 만족해야 합니다.</p><div className="ca-scroll ca-table-limit"><table><thead><tr><th>DMA producer</th><th>완료 bit → SS 대기</th><th>SS time_id</th><th>완료 후 clear</th></tr></thead><tbody>{data.dependencies.map((d, i) => { const c = data.dma_commands.find(c => c.id === d.from)!; const s = data.steps.find(s => s.id === d.to)!; return <tr key={i}><td><button onClick={() => selectEvent(c)}>{c.id} · {c.role}</button></td><td>{hex(d.mask)} → {condition(s)}</td><td>{s.time_id}</td><td>{s.clears.map(c => `${c.register} / ${hex(c.mask)}`).join(', ')}</td></tr>; })}</tbody></table></div></div>
    </>}

    {tab === 'diagnostics' && <>
      <div className="ca-panel"><h2>분석 범위와 해석</h2><p>소스를 실행하지 않는 정적 분석입니다. main 호출, 스케줄 구조체, MMU 인자를 복원하고 DMA role/shape/master/VA/semaphore는 생성 주석에서 읽습니다.</p><p>MMU access는 <code>address, selection_mask, enable_value</code> 순서로 해석합니다. 구조체의 action_val/action_mask 이름 대신 실제 호출 인자 순서를 따릅니다. 예제 (mask=1, value=0)는 VA0 차단입니다.</p><p>{data.profile.evidence}</p><p>MMU 매핑과 access가 미설정인 슬롯은 0으로 가정하지 않습니다. DMA의 packed WH/C, mode, mmu_sema는 원본과 함께 제공하며 일반적인 strided 전송 크기를 임의로 추정하지 않습니다.</p></div>
      <div className="ca-panel"><h2>진단 {data.warnings.length}건</h2>{!data.warnings.length && <p>지원하는 생성 코드 형식 내에서 파싱 진단이 없습니다. 실행 시점 검증을 의미하지는 않습니다.</p>}{data.warnings.map((w, i) => <div className="ca-warning" key={i}><b>{w.code}</b><p>{w.message}</p>{w.source && sourceButton(w.source)}</div>)}</div>
      <div className="ca-panel"><h2>동기화와 종료 처리</h2><div className="ca-scroll"><table><thead><tr><th>Thread</th><th>호출</th><th>근거</th></tr></thead><tbody>{data.sync.map((s, i) => <tr key={i}><td>{s.thread}</td><td><code>{s.function}({s.arguments.join(', ')})</code></td><td>{sourceButton(s.source)}</td></tr>)}</tbody></table></div></div>
    </>}

    {selected && <div className="ca-detail-backdrop" onClick={() => setSelected(null)}><aside className="ca-detail" aria-label="이벤트 상세" onClick={e => e.stopPropagation()}><div className="ca-heading"><h2>{selected.id} · {selected.block}</h2><button onClick={() => setSelected(null)} aria-label="상세 닫기">닫기 ✕</button></div><p>{condition(selected)} · local time_id {selected.time_id}</p>
      {'kind' in selected ? <><h3>{selected.master} / CONFIG{selected.config}</h3><p>선택 mask <code>{hex(selected.mask)}</code> · {selected.kind === 'table' ? 'packed table' : 'enable value'} <code>{hex(selected.value)}</code></p><table><thead><tr><th>VA</th><th>BANK 이전 → 이후</th><th>Access 이전 → 이후</th></tr></thead><tbody>{selected.changes.map(c => <tr key={c.va}><td>{c.va}</td><td>{c.previous_bank ?? '?'} → {c.bank ?? '?'}</td><td>{String(c.previous_enabled ?? '?')} → {selected.kind === 'access' ? String(c.enabled) : '유지'}</td></tr>)}</tbody></table></> : <DmaDetail command={selected} gprs={gprs} setGprs={setGprs} />}
      <h3>원본 근거</h3>{sourceButton(selected.source)}<pre>{selected.source.text}</pre>{'parameter_source' in selected && selected.parameter_source && <>{sourceButton(selected.parameter_source)}<pre>{selected.parameter_source.text}</pre></>}
    </aside></div>}
  </section>;
}

function DmaDetail({ command: c, gprs, setGprs }: { command: DmaCommand; gprs: Record<string, string>; setGprs: (v: Record<string, string>) => void }) {
  const entered = c.gpr !== null ? gprs[String(c.gpr)] ?? '' : '';
  let resolved = '런타임 값 미입력';
  try {
    if (entered.trim() && c.base_value !== null && c.ddr_offset !== null) {
      const n = BigInt(entered); if (n < 0n || n > 0xffffffffn) throw new Error();
      resolved = `0x${(n * 4n + BigInt(c.base_value) + BigInt(c.ddr_offset)).toString(16)}`;
    }
  } catch { resolved = '0~0xffffffff 정수를 입력하세요'; }
  return <>{c.mapping_status !== 'annotated_va' && <div className="ca-note">주소에서 계산한 VA {c.address_va ?? '?'}와 주석 VA {c.va ?? '?'}가 다릅니다. 표시 BANK는 주석 VA를 MMU table에 대입한 후보이며 물리 주소는 미확정입니다.</div>}<h3>{c.role} · {c.direction}</h3><dl className="ca-dl"><dt>DDR 수식</dt><dd><code>{c.ddr_expression}</code></dd><dt>TCM virtual</dt><dd>{hex(c.tcm_address)} · address VA {c.address_va ?? '?'} / 주석 {c.master} VA {c.va ?? '?'}</dd><dt>TCM physical</dt><dd>BANK {c.bank ?? '?'} + {hex(c.tcm_bank_offset)} = {hex(c.tcm_physical_address)} (32 KiB/BANK profile)</dd><dt>Shape / 크기</dt><dd>{c.shape.join(' × ') || '미확정'} / {c.bytes?.toLocaleString() ?? '?'} bytes (flat transfer)</dd><dt>완료 semaphore</dt><dd>lsema[{c.completion.id ?? '?'}] · mask {hex(c.completion.mask)} · count {c.values.sema_cnt}</dd></dl>
    {c.gpr !== null && <label className="ca-gpr">런타임 gpr{c.gpr} 값 <input placeholder="예: 0x10000000" value={entered} onChange={e => setGprs({ ...gprs, [String(c.gpr)]: e.target.value })} /><b>DDR = {resolved}</b></label>}
    <h3>Shape · Stride · Control 원본 필드</h3><table><thead><tr><th>인자</th><th>원본 표현식</th><th>정수</th></tr></thead><tbody>{Object.entries(c.raw_arguments).map(([name, v]) => <tr key={name}><td>{name}</td><td><code>{v}</code></td><td>{c.values[name] ?? 'runtime'}</td></tr>)}</tbody></table><p className="ca-muted">ddr_st0/1, tcm_st0/1은 명령에 기록된 stride 값입니다. WH/C는 packed 레지스터 값이며 tensor shape와 구분합니다.</p></>;
}
