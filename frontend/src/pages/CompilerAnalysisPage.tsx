import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CompilerAnalysisViewer } from '../features/compiler-analysis';
import type { Analysis, LayerIndex, Source } from '../features/compiler-analysis';
import { useProjectStore } from '../stores/projectStore';
import { api } from '../api/client';

export default function CompilerAnalysisPage() {
  const project = useProjectStore(s => s.project);
  const activeLayer = useProjectStore(s => s.activeLayer);
  const setActiveLayer = useProjectStore(s => s.setActiveLayer);
  const navigate = useNavigate();
  const [layers, setLayers] = useState<LayerIndex[]>([]);
  const [data, setData] = useState<Analysis | null>(null);
  const [error, setError] = useState('');
  const [source, setSource] = useState<{ source: Source; content: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const [sourceError, setSourceError] = useState('');
  useEffect(() => {
    setLayers([]); setData(null); setError(''); setSource(null);
    if (!project) return;
    const ctrl = new AbortController();
    api.getAnalysisLayers(project.path, ctrl.signal).then(r => {
      setLayers(r.layers);
      if (r.layers.length && !r.layers.some(l => l.number === activeLayer)) setActiveLayer(r.layers[0].number);
      if (!r.layers.length) setError('DS/SS layer 폴더가 없습니다. compiler_output3처럼 ds와 ss를 포함하는 폴더를 열어 주세요.');
    }).catch(e => { if (!ctrl.signal.aborted) setError(String(e.message)); });
    return () => ctrl.abort();
  }, [project?.path, revision]);
  useEffect(() => {
    setData(null); setSource(null);
    if (!project || !layers.some(l => l.number === activeLayer)) return;
    setError('');
    const ctrl = new AbortController();
    api.getLayerAnalysis(project.path, activeLayer, ctrl.signal).then(setData).catch(e => { if (!ctrl.signal.aborted) setError(String(e.message)); });
    return () => ctrl.abort();
  }, [project?.path, layers, activeLayer]);
  const openSource = async (s: Source) => {
    if (!project) return;
    setSourceError('');
    try { const r = await api.getCodeContent(project.path, s.file); setSource({ source: s, content: r.content }); }
    catch (e) { setSourceError((e as Error).message); }
  };
  if (!project) return <div style={{ padding: 30 }}>Workspace를 먼저 열어 주세요. <button className="btn" onClick={() => navigate('/project')}>Open Workspace</button></div>;
  return <div style={{ overflow: 'auto', height: '100%', background: '#101827', color: '#e6eef8' }}>
    <div style={{ display: 'flex', gap: 14, padding: '14px 26px', alignItems: 'center', borderBottom: '1px solid #2b3b50', flexWrap: 'wrap' }}>
      <label>Layer <select aria-label="Layer 선택" value={activeLayer} onChange={e => setActiveLayer(Number(e.target.value))} style={{ marginLeft: 8, background: '#203047', color: '#e6eef8', padding: 7 }}>{layers.map(l => <option key={l.number} value={l.number}>Layer {l.number} · {l.threads.join(' + ').toUpperCase()}</option>)}</select></label>
      <span style={{ color: '#9aaec5', fontSize: 12 }}>{layers.length} Layers · {project.path}</span>
      <button className="btn" onClick={() => setRevision(r => r + 1)}>소스 다시 분석</button><button className="btn" onClick={() => navigate('/code')}>DS / SS 소스 보기</button>
    </div>
    {error ? <div role="alert" style={{ padding: 26, color: '#fda4af' }}>{error}</div> : !data ? <div style={{ padding: 26 }}>Layer 코드를 분석하고 있습니다…</div> : <CompilerAnalysisViewer key={`${project.path}:${data.layer}:${revision}`} data={data} onSource={openSource} />}
    {sourceError && <div role="alert" style={{ padding: 20 }}>{sourceError}</div>}
    {source && <div style={{ position: 'fixed', inset: 30, zIndex: 1100, padding: 24, background: '#101b2c', border: '1px solid #4c678b', boxShadow: '0 0 0 100vmax #000a', display: 'flex', flexDirection: 'column' }}><div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}><b>{source.source.file}:{source.source.line}</b><button className="btn" onClick={() => setSource(null)}>소스 닫기 ✕</button></div><div style={{ overflow: 'auto' }}><pre style={{ fontSize: 12, lineHeight: 1.7, margin: 0 }}>{source.content.split('\n').map((line, i) => <div key={i} ref={el => { if (i + 1 === source.source.line) el?.scrollIntoView({ block: 'center' }); }} style={{ background: i + 1 === source.source.line ? '#36506a' : undefined, padding: '0 10px', minWidth: 'max-content' }}><span style={{ display: 'inline-block', width: 50, color: '#748ba6', userSelect: 'none' }}>{i + 1}</span>{line}</div>)}</pre></div></div>}
  </div>;
}
