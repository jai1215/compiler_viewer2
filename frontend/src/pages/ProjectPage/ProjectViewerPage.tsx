import { useState, useEffect, useMemo } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useGraphStore } from '../../stores/graphStore';
import { api } from '../../api/client';
import GraphPage from '../GraphPage';
import { JsonView, allExpanded, defaultStyles } from 'react-json-view-lite';
import 'react-json-view-lite/dist/index.css';
import {
  FolderOpen,
  GitBranch,
  Cpu,
  Clock,
  Database,
  Info,
  TrendingUp,
  Sliders,
  HelpCircle,
  FileJson
} from 'lucide-react';

const ROLE_COLORS: Record<string, string> = {
  // Cool colors for DMA
  PARAM_DMA: '#2563eb', // Indigo-blue
  IF0_DMA: '#4f46e5',   // Indigo
  WT_DMA: '#7c3aed',    // Purple
  OF0_DMA: '#0891b2',   // Cyan
  
  // Warm colors for CFC / CECFC
  PARAM_CFC: '#f97316',  // Orange
  IF0_CECFC: '#10b981',  // Emerald
  WT_CECFC: '#eab308',  // Yellow
  OF0_CECFC: '#ef4444',  // Red
};

function getRoleColor(role: string): string {
  if (ROLE_COLORS[role]) return ROLE_COLORS[role];
  if (role.includes('DMA')) return '#3b82f6'; // general DMA blue
  return '#f43f5e'; // general CFC/CECFC rose
}

export default function ProjectViewerPage() {
  const project = useProjectStore((s) => s.project);
  const stages = useProjectStore((s) => s.stages);
  const activeStage = useProjectStore((s) => s.activeStage);
  const setActiveStage = useProjectStore((s) => s.setActiveStage);
  const setGraphData = useGraphStore((s) => s.setGraphData);

  const [stageData, setStageData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stage 2 States
  const [selectedOp, setSelectedOp] = useState<string>('7');
  const [hoveredSlot, setHoveredSlot] = useState<any>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [zoomX, setZoomX] = useState<number>(100);
  const [zoomY, setZoomY] = useState<number>(16); // compact default
  const [visibleRoles, setVisibleRoles] = useState<Record<string, boolean>>({});

  // Dynamically collect unique roles for the selected op
  const uniqueRoles = useMemo(() => {
    if (!stageData || !stageData.layer_schedule_plans) return [];
    const plan = stageData.layer_schedule_plans[selectedOp];
    if (!plan || !plan.bank_allocation) return [];
    const rolesSet = new Set<string>();
    Object.values(plan.bank_allocation).forEach((slots: any) => {
      slots.forEach((s: any) => {
        if (s.role) rolesSet.add(s.role);
      });
    });
    return Array.from(rolesSet).sort();
  }, [stageData, selectedOp]);

  // 1. Fetch stage content when activeStage changes
  useEffect(() => {
    if (!project || !activeStage) return;

    setIsLoading(true);
    setError(null);
    setStageData(null);

    const loadStage = async () => {
      try {
        const data = await api.getStageData(project.path, activeStage);
        if (activeStage === 'stage0' || activeStage === 'stage1') {
          // Graph stages: set in graph store so <GraphPage /> shows it
          setGraphData(data, `${project.path}/${activeStage}/graph.json`);
        } else {
          // Scheduling / Command stages: set in local state
          setStageData(data);
          
          // For Stage 2, default to "7" if it exists in the schedule plans, otherwise the first key
          if (activeStage === 'stage2' && data.layer_schedule_plans) {
            const keys = Object.keys(data.layer_schedule_plans);
            if (keys.includes('7')) {
              setSelectedOp('7');
            } else if (keys.length > 0) {
              setSelectedOp(keys[0]);
            }
          }
        }
      } catch (err: any) {
        console.error('Failed to load stage data:', err);
        setError(err.message || 'Failed to load stage data');
      } finally {
        setIsLoading(false);
      }
    };

    loadStage();
  }, [project, activeStage, setGraphData]);

  // Handle stage tab click
  const handleTabChange = (stageKey: string) => {
    setActiveStage(stageKey);
  };

  // Compute bank allocation parameters for Gantt Chart (Stage 2)
  const bankAllocationTimeline = useMemo(() => {
    if (activeStage !== 'stage2' || !stageData || !stageData.layer_schedule_plans) return null;
    const plan = stageData.layer_schedule_plans[selectedOp];
    if (!plan || !plan.bank_allocation) return null;

    const modules = Object.keys(plan.bank_allocation);
    if (modules.length === 0) return null;

    // We process the modules (currently CECFC0)
    const result: Record<string, any> = {};

    for (const mod of modules) {
      const rawSlots: any[] = plan.bank_allocation[mod] || [];
      // Filter out slots whose role is unchecked
      const slots = rawSlots.filter(s => visibleRoles[s.role] !== false);
      
      if (slots.length === 0) {
        result[mod] = { maxSemaphore: 1, checkpoints: [0], bankLanes: {} };
        continue;
      }

      // Find max semaphore to establish timeline bounds
      const maxSemaphore = Math.max(...slots.map((s) => s.semaphore), 1);

      // Collect all unique semaphore checkpoints for vertical gridlines
      const checkpoints = Array.from(new Set([0, ...slots.map((s) => s.semaphore)])).sort(
        (a, b) => a - b
      );

      // Map slots to start/end semaphores and group by bank_idx
      const slotsByBank: Record<number, any[]> = {};
      slots.forEach((slot) => {
        const bankIdx = slot.bank_idx;
        if (!slotsByBank[bankIdx]) slotsByBank[bankIdx] = [];
        slotsByBank[bankIdx].push(slot);
      });

      const bankLanes: Record<number, any> = {};

      Object.entries(slotsByBank).forEach(([bankStr, bSlots]) => {
        const bankIdx = parseInt(bankStr);
        // Sort by semaphore ascending to find previous same-role blocks
        const sorted = [...bSlots].sort((a, b) => a.semaphore - b.semaphore);

        // Calculate intervals
        const processedSlots = sorted.map((slot) => {
          const end = slot.semaphore;
          // Find same-role previous slot in this bank
          const prev = sorted
            .slice(0, sorted.indexOf(slot))
            .reverse()
            .find((p) => p.role === slot.role && p.semaphore < slot.semaphore);

          const start = prev ? prev.semaphore : 0;
          return {
            ...slot,
            start,
            end,
          };
        });

        // Resolve overlaps within this bank by dividing into sub-lanes
        const lanes: Array<Array<any>> = [];
        processedSlots.forEach((slot) => {
          let laneIdx = 0;
          while (true) {
            if (!lanes[laneIdx]) {
              lanes[laneIdx] = [];
            }
            const overlap = lanes[laneIdx].some(
              (existing) => Math.max(existing.start, slot.start) < Math.min(existing.end, slot.end)
            );
            if (!overlap) {
              lanes[laneIdx].push(slot);
              slot.laneIdx = laneIdx;
              break;
            }
            laneIdx++;
          }
        });

        bankLanes[bankIdx] = {
          slots: processedSlots,
          totalLanes: lanes.length || 1,
        };
      });

      result[mod] = {
        maxSemaphore,
        checkpoints,
        bankLanes,
      };
    }

    return result;
  }, [activeStage, stageData, selectedOp, visibleRoles]);

  // Op dropdown options (Stage 2)
  const opOptions = useMemo(() => {
    if (!stageData || !stageData.layer_schedule_plans) return [];
    return Object.keys(stageData.layer_schedule_plans).sort((a, b) => {
      const na = parseInt(a);
      const nb = parseInt(b);
      if (isNaN(na) || isNaN(nb)) return a.localeCompare(b);
      return na - nb;
    });
  }, [stageData]);

  // Render Tooltip for Gantt Chart
  const renderTooltip = () => {
    if (!hoveredSlot) return null;
    return (
      <div
        style={{
          position: 'fixed',
          left: tooltipPos.x + 15,
          top: tooltipPos.y + 15,
          zIndex: 10000,
          background: '#0f172a',
          border: '1px solid #334155',
          borderRadius: '8px',
          padding: '12px',
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
          maxWidth: '320px',
          fontSize: '11px',
          color: '#cbd5e1',
          pointerEvents: 'none',
          fontFamily: 'var(--font-mono)',
          lineHeight: '1.4',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', borderBottom: '1px solid #1e293b', paddingBottom: '6px' }}>
          <span style={{ fontWeight: '700', color: getRoleColor(hoveredSlot.role) }}>{hoveredSlot.role}</span>
          <span style={{ background: '#1e293b', color: '#94a3b8', borderRadius: '4px', padding: '1px 6px', fontSize: '10px' }}>Slot #{hoveredSlot.bankslot_id}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '4px' }}>
          <span style={{ color: '#94a3b8' }}>Bank Index:</span>
          <span>{hoveredSlot.bank_idx}</span>
          
          <span style={{ color: '#94a3b8' }}>Semaphore:</span>
          <span style={{ color: '#38bdf8', fontWeight: '600' }}>{hoveredSlot.semaphore} (spans {hoveredSlot.start} → {hoveredSlot.end})</span>
          
          <span style={{ color: '#94a3b8' }}>Data Type:</span>
          <span>{hoveredSlot.data_type}</span>
          
          <span style={{ color: '#94a3b8' }}>Size:</span>
          <span>{(hoveredSlot.size / 1024).toFixed(1)} kB ({hoveredSlot.size} B)</span>
          
          <span style={{ color: '#94a3b8' }}>Tensor IDs:</span>
          <span style={{ color: '#10b981' }}>{hoveredSlot.tensor_idx?.join(', ') || 'N/A'}</span>

          {hoveredSlot.tcm_shape && (
            <>
              <span style={{ color: '#94a3b8' }}>TCM Shape:</span>
              <span>[{hoveredSlot.tcm_shape.join('×')}]</span>
            </>
          )}

          {hoveredSlot.subblock_idx && (
            <>
              <span style={{ color: '#94a3b8' }}>Subblock:</span>
              <span>[{hoveredSlot.subblock_idx.join(', ')}]</span>
            </>
          )}
        </div>
      </div>
    );
  };

  // If no project workspace is active
  if (!project) {
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', color: 'var(--text-muted)' }}>
        <FolderOpen size={48} style={{ opacity: 0.2 }} />
        <div style={{ textAlign: 'center' }}>
          <h3 style={{ fontSize: '18px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '8px' }}>No Workspace Loaded</h3>
          <p style={{ fontSize: '13px', margin: 0 }}>
            Open a workspace containing stage directories from the <a href="/project" style={{ color: 'var(--accent)', textDecoration: 'none' }}>Project page</a> first.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090d16', color: '#f8fafc', overflow: 'hidden' }}>
      
      {/* 1. Header showing project workspace path */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', borderBottom: '1px solid #1e293b', background: '#0d1321' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '6px', background: 'rgba(56, 189, 248, 0.1)', borderRadius: '6px', color: '#38bdf8' }}>
            <Cpu size={18} />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: '700' }}>NPU Compiler Stage Viewer</div>
            <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <span>Workspace:</span>
              <code style={{ background: '#1e293b', padding: '1px 6px', borderRadius: '4px', color: '#cbd5e1' }}>{project.path}</code>
            </div>
          </div>
        </div>

        {/* 2. Top-level stage tabs */}
        <div style={{ display: 'flex', background: '#131c31', padding: '4px', borderRadius: '8px', border: '1px solid #233150' }}>
          {['stage0', 'stage1', 'stage2', 'stage3'].map((stageKey) => {
            const exists = stages ? !!stages[stageKey] : false;
            const isActive = activeStage === stageKey;
            
            let label = '';
            if (stageKey === 'stage0') label = 'Stage 0: Input';
            if (stageKey === 'stage1') label = 'Stage 1: Output';
            if (stageKey === 'stage2') label = 'Stage 2: Scheduling';
            if (stageKey === 'stage3') label = 'Stage 3: Commands';

            return (
              <button
                key={stageKey}
                onClick={() => exists && handleTabChange(stageKey)}
                disabled={!exists}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '11px',
                  fontWeight: '600',
                  cursor: exists ? 'pointer' : 'not-allowed',
                  background: isActive ? '#38bdf8' : 'transparent',
                  color: isActive ? '#0f172a' : exists ? '#94a3b8' : '#475569',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: isActive ? '0 4px 10px -2px rgba(56, 189, 248, 0.4)' : 'none'
                }}
              >
                {stageKey === 'stage0' && <GitBranch size={13} />}
                {stageKey === 'stage1' && <GitBranch size={13} />}
                {stageKey === 'stage2' && <Clock size={13} />}
                {stageKey === 'stage3' && <Sliders size={13} />}
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Loader & Errors */}
      {isLoading && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
          <div style={{ width: '32px', height: '32px', border: '3px solid rgba(255,255,255,0.05)', borderTop: '3px solid #38bdf8', borderRadius: '50%', animation: 'stage-spin 0.8s linear infinite' }} />
          <style dangerouslySetInnerHTML={{__html: `@keyframes stage-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}} />
          <div style={{ fontSize: '12px', color: '#94a3b8' }}>Loading stage content…</div>
        </div>
      )}

      {error && !isLoading && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', color: '#f87171' }}>
          <span style={{ fontSize: '32px', marginBottom: '12px' }}>⚠</span>
          <div style={{ fontSize: '15px', fontWeight: '700' }}>Error Loading Stage</div>
          <p style={{ fontSize: '13px', color: '#cbd5e1', marginTop: '6px', maxWidth: '500px', textAlign: 'center', lineHeight: '1.5' }}>{error}</p>
        </div>
      )}

      {/* 4. Tab contents */}
      {!isLoading && !error && (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          
          {/* Stage 0 & 1 Panels: render standard GraphPage */}
          {(activeStage === 'stage0' || activeStage === 'stage1') && (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <GraphPage />
            </div>
          )}

          {/* Stage 2 Panel: Scheduling Visualization */}
          {activeStage === 'stage2' && stageData && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Op selector and basic info */}
              <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '24px', alignItems: 'start' }}>
                
                {/* Op selector card */}
                <div style={{ background: '#0d1321', border: '1px solid #1e293b', borderRadius: '10px', padding: '16px' }}>
                  <label htmlFor="op-select" style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                    Select Scheduled Op
                  </label>
                  <select
                    id="op-select"
                    value={selectedOp}
                    onChange={(e) => setSelectedOp(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: '#131c31',
                      border: '1px solid #233150',
                      borderRadius: '6px',
                      color: '#fff',
                      fontSize: '13px',
                      fontWeight: '600',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    {opOptions.map((op) => (
                      <option key={op} value={op}>
                        Operation {op}
                      </option>
                    ))}
                  </select>

                  <div style={{ marginTop: '16px', borderTop: '1px solid #1e293b', paddingTop: '16px', fontSize: '11px', color: '#94a3b8', lineHeight: '1.6' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Scheduler:</span>
                      <span style={{ color: '#cbd5e1', fontWeight: '600' }}>
                        {stageData.layer_schedule_plans[selectedOp]?.scheduler_names?.[selectedOp] || 'N/A'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Layer Index:</span>
                      <span style={{ color: '#cbd5e1', fontWeight: '600' }}>
                        {stageData.layer_schedule_plans[selectedOp]?.layer_idx ?? 'N/A'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Engine Cores (CE):</span>
                      <span style={{ color: '#cbd5e1', fontWeight: '600' }}>
                        {stageData.layer_schedule_plans[selectedOp]?.ce_num ?? 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Flags card */}
                {stageData.layer_schedule_plans[selectedOp]?.flags?.[selectedOp] && (
                  <div style={{ background: '#0d1321', border: '1px solid #1e293b', borderRadius: '10px', padding: '16px' }}>
                    <div style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Info size={13} /> Scheduling Method Flags
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                      {Object.entries(stageData.layer_schedule_plans[selectedOp].flags[selectedOp]).map(([key, val]) => (
                        <div key={key} style={{ background: '#131c31', border: '1px solid #233150', borderRadius: '6px', padding: '8px 12px' }}>
                          <div style={{ fontSize: '10px', color: '#94a3b8', fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>{key}</div>
                          <div style={{ fontSize: '12px', fontWeight: '700', color: val === null || val === false ? '#64748b' : '#38bdf8', marginTop: '4px' }}>
                            {val === null ? 'NULL' : String(val)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Bank Allocation Gantt Chart */}
              {bankAllocationTimeline && bankAllocationTimeline[Object.keys(bankAllocationTimeline)[0]] ? (
                <div style={{ background: '#0d1321', border: '1px solid #1e293b', borderRadius: '10px', padding: '20px', display: 'flex', flexDirection: 'column' }}>
                  
                  {/* Module header, Zoom Controls & Role legend */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #1e293b', paddingBottom: '12px', marginBottom: '16px', gap: '12px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <TrendingUp size={16} style={{ color: '#38bdf8' }} />
                        <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>
                          Bank Allocation Timeline ({Object.keys(bankAllocationTimeline)[0]})
                        </h4>
                      </div>
                      
                      {/* Zoom Controls */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#131c31', padding: '4px 8px', borderRadius: '6px', border: '1px solid #233150' }}>
                        <span style={{ fontSize: '10px', fontWeight: '600', color: '#94a3b8' }}>Width:</span>
                        <button onClick={() => setZoomX(prev => Math.max(50, prev - 25))} style={{ background: '#1e293b', border: 'none', color: '#fff', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>-</button>
                        <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', minWidth: '32px', textAlign: 'center' }}>{zoomX}%</span>
                        <button onClick={() => setZoomX(prev => Math.min(400, prev + 25))} style={{ background: '#1e293b', border: 'none', color: '#fff', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>+</button>
                        
                        <div style={{ width: '1px', height: '12px', background: '#233150', margin: '0 4px' }} />

                        <span style={{ fontSize: '10px', fontWeight: '600', color: '#94a3b8' }}>Height:</span>
                        <button onClick={() => setZoomY(prev => Math.max(10, prev - 2))} style={{ background: '#1e293b', border: 'none', color: '#fff', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>-</button>
                        <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', minWidth: '32px', textAlign: 'center' }}>{zoomY}px</span>
                        <button onClick={() => setZoomY(prev => Math.min(40, prev + 2))} style={{ background: '#1e293b', border: 'none', color: '#fff', borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>+</button>
                      </div>
                    </div>

                    {/* Role Legends with Checkboxes */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                      {uniqueRoles.map((role) => {
                        const color = getRoleColor(role);
                        const isVisible = visibleRoles[role] !== false;
                        return (
                          <label
                            key={role}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontSize: '10px',
                              cursor: 'pointer',
                              userSelect: 'none',
                              color: isVisible ? '#cbd5e1' : '#475569',
                              transition: 'color 0.2s',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isVisible}
                              onChange={() => {
                                setVisibleRoles((prev) => ({
                                  ...prev,
                                  [role]: prev[role] === false ? true : false,
                                }));
                              }}
                              style={{
                                cursor: 'pointer',
                                accentColor: color,
                                margin: 0,
                              }}
                            />
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, display: 'inline-block' }} />
                            <span>{role}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Gantt Timeline wrapper with overflow scroll */}
                  <div style={{ width: '100%', overflowX: 'auto', border: '1px solid #1e293b', borderRadius: '8px', background: '#080c14' }}>
                    <div style={{ width: `${zoomX}%`, minWidth: '100%', padding: '12px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
                      {Object.entries(bankAllocationTimeline).map(([modName, modTimeline]: [string, any]) => {
                        const { maxSemaphore, checkpoints, bankLanes } = modTimeline;
                        const banks = Object.keys(bankLanes).map((k) => parseInt(k)).sort((a, b) => a - b);
                        const totalBanks = banks.length > 0 ? Math.max(...banks) + 1 : 16;
                        const bankIndices = Array.from({ length: totalBanks }, (_, i) => i);

                        return (
                          <div key={modName} style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
                            
                            {/* Horizontal timeline headers */}
                            <div style={{ display: 'flex', width: '100%', marginBottom: '6px' }}>
                              <div style={{ width: '80px', flexShrink: 0 }} /> {/* spacer label */}
                              
                              <div style={{ flex: 1, position: 'relative', height: '18px' }}>
                                {/* Checkpoint text labels */}
                                {checkpoints.map((cp: number) => {
                                  const leftPct = (cp / maxSemaphore) * 100;
                                  return (
                                    <div
                                      key={cp}
                                      style={{
                                        position: 'absolute',
                                        left: `${leftPct}%`,
                                        transform: 'translateX(-50%)',
                                        fontSize: '9px',
                                        color: '#94a3b8',
                                        fontFamily: 'var(--font-mono)',
                                        fontWeight: '700',
                                        top: '0px',
                                      }}
                                    >
                                      {cp}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Lanes content */}
                            <div style={{ display: 'flex', flexDirection: 'column', border: '1px solid #1e293b', borderRadius: '6px', overflow: 'hidden', background: '#080c14' }}>
                              {bankIndices.map((bIdx) => {
                                const bData = bankLanes[bIdx] || { slots: [], totalLanes: 1 };
                                const rowHeight = bData.totalLanes * (zoomY + 4) + 4;

                                return (
                                  <div
                                    key={bIdx}
                                    style={{
                                      display: 'flex',
                                      borderBottom: bIdx === totalBanks - 1 ? 'none' : '1px solid #111a2e',
                                      minHeight: `${rowHeight}px`,
                                      alignItems: 'stretch',
                                    }}
                                  >
                                    {/* Bank label */}
                                    <div
                                      style={{
                                        width: '80px',
                                        flexShrink: 0,
                                        background: '#0d1321',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        borderRight: '1px solid #1e293b',
                                        fontSize: '10px',
                                        fontWeight: '600',
                                        color: '#94a3b8',
                                        padding: '2px',
                                      }}
                                    >
                                      Bank #{bIdx}
                                    </div>

                                    {/* Graph Area */}
                                    <div style={{ flex: 1, position: 'relative', overflow: 'hidden', minHeight: `${rowHeight}px` }}>
                                      {/* Gridlines */}
                                      {checkpoints.map((cp: number) => {
                                        const leftPct = (cp / maxSemaphore) * 100;
                                        return (
                                          <div
                                            key={cp}
                                            style={{
                                              position: 'absolute',
                                              left: `${leftPct}%`,
                                              top: 0,
                                              bottom: 0,
                                              borderLeft: '1px dashed #111a2e',
                                              zIndex: 1,
                                              pointerEvents: 'none',
                                            }}
                                          />
                                        );
                                      })}

                                      {/* Render slot blocks */}
                                      {bData.slots.map((slot: any) => {
                                        const leftPct = (slot.start / maxSemaphore) * 100;
                                        const widthPct = ((slot.end - slot.start) / maxSemaphore) * 100;
                                        const topPos = 2 + slot.laneIdx * (zoomY + 4);
                                        const color = getRoleColor(slot.role);

                                        return (
                                          <div
                                            key={slot.bankslot_id}
                                            onMouseEnter={() => setHoveredSlot(slot)}
                                            onMouseMove={(e) => setTooltipPos({ x: e.clientX, y: e.clientY })}
                                            onMouseLeave={() => setHoveredSlot(null)}
                                            style={{
                                              position: 'absolute',
                                              left: `${leftPct}%`,
                                              width: `${widthPct}%`,
                                              top: `${topPos}px`,
                                              height: `${zoomY}px`,
                                              background: `linear-gradient(135deg, ${color}cc, ${color})`,
                                              border: `1px solid ${color}`,
                                              borderRadius: '3px',
                                              cursor: 'pointer',
                                              zIndex: 2,
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              padding: '0 2px',
                                              boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                                              overflow: 'hidden',
                                              transition: 'filter 0.2s',
                                            }}
                                            onMouseOver={(e) => {
                                              e.currentTarget.style.filter = 'brightness(1.15)';
                                            }}
                                            onMouseOut={(e) => {
                                              e.currentTarget.style.filter = 'none';
                                            }}
                                          >
                                            <div
                                              style={{
                                                fontSize: zoomY < 14 ? '7px' : '9px',
                                                fontWeight: '700',
                                                color: '#fff',
                                                whiteSpace: 'nowrap',
                                                textOverflow: 'ellipsis',
                                                overflow: 'hidden',
                                                textShadow: '0 1px 1px rgba(0,0,0,0.5)',
                                              }}
                                            >
                                              {slot.role}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ background: '#0d1321', border: '1px solid #1e293b', borderRadius: '10px', padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
                  <HelpCircle size={32} style={{ opacity: 0.2, marginBottom: '8px' }} />
                  <div>No Bank Allocation data available for this operation.</div>
                </div>
              )}

              {/* Tensor layouts table */}
              {stageData.tensor_layouts && (
                <div style={{ background: '#0d1321', border: '1px solid #1e293b', borderRadius: '10px', padding: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #1e293b', paddingBottom: '12px', marginBottom: '16px' }}>
                    <Database size={16} style={{ color: '#10b981' }} />
                    <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>Physical Tensor Layout Address Mapping</h4>
                  </div>
                  
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left', color: '#cbd5e1' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid #233150', color: '#94a3b8', fontWeight: '600' }}>
                          <th style={{ padding: '8px 12px' }}>Tensor ID</th>
                          <th style={{ padding: '8px 12px' }}>Sub Shapes</th>
                          <th style={{ padding: '8px 12px' }}>Physical Address</th>
                          <th style={{ padding: '8px 12px' }}>Size (Bytes)</th>
                          <th style={{ padding: '8px 12px' }}>Indices</th>
                          <th style={{ padding: '8px 12px' }}>Head Split</th>
                          <th style={{ padding: '8px 12px' }}>Spatial Axes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(stageData.tensor_layouts).map(([tId, tData]: [string, any]) => (
                          <tr key={tId} style={{ borderBottom: '1px solid #111a2e', background: '#080c14' }} onMouseOver={(e) => e.currentTarget.style.background = '#0e172a'} onMouseOut={(e) => e.currentTarget.style.background = '#080c14'}>
                            <td style={{ padding: '10px 12px', fontWeight: '700', color: '#38bdf8' }}>
                              Tensor #{tId}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                              {tData.sub_shapes?.map((s: number[]) => `[${s.join('×')}]`).join(', ') || '[]'}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#fbbf24', fontWeight: '600' }}>
                              {tData.sub_pa?.map((pa: number) => `0x${pa.toString(16).toUpperCase()} (${pa})`).join(', ') || 'N/A'}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                              {tData.sub_sizes?.map((sz: number) => sz.toLocaleString()).join(', ') || '0'}
                            </td>
                            <td style={{ padding: '10px 12px', color: '#94a3b8' }}>
                              {tData.sub_tensor_indices?.join(', ') || '0'}
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              <span style={{
                                padding: '2px 6px',
                                borderRadius: '4px',
                                background: tData.head_split ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                                color: tData.head_split ? '#f87171' : '#34d399',
                                fontSize: '10px',
                                fontWeight: '600'
                              }}>
                                {tData.head_split ? 'Split' : 'No'}
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px', color: '#94a3b8' }}>
                              {tData.spatial_axes?.join(', ') || 'None'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* MMU activation conditions */}
              {stageData.layer_mmu_infos?.[selectedOp] && (
                <div style={{ background: '#0d1321', border: '1px solid #1e293b', borderRadius: '10px', padding: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #1e293b', paddingBottom: '12px', marginBottom: '16px' }}>
                    <Sliders size={16} style={{ color: '#fbbf24' }} />
                    <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>Layer MMU Activation Settings (Op {selectedOp})</h4>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                    {Object.entries(stageData.layer_mmu_infos[selectedOp]).map(([portName, items]: [string, any]) => (
                      <div key={portName} style={{ background: '#080c14', border: '1px solid #1e293b', borderRadius: '8px', padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', borderBottom: '1px solid #111a2e', paddingBottom: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: '700', fontFamily: 'var(--font-mono)', color: '#38bdf8' }}>{portName}</span>
                          <span style={{ fontSize: '10px', background: '#1e293b', color: '#94a3b8', borderRadius: '4px', padding: '1px 6px' }}>
                            {items.length} condition{items.length > 1 ? 's' : ''}
                          </span>
                        </div>

                        {items.map((item: any, idx: number) => (
                          <div key={idx} style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: '#94a3b8' }}>Data Type:</span>
                              <span style={{ fontWeight: '600', color: '#cbd5e1' }}>{item.data_type}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: '#94a3b8' }}>Bank Indices:</span>
                              <span style={{ color: '#10b981', fontWeight: '600' }}>[{item.bank_indices?.join(', ')}]</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: '#94a3b8' }}>Lifetime (Sema):</span>
                              <span style={{ color: '#fbbf24', fontWeight: '700' }}>{item.lifetime?.join(' → ')}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: '#94a3b8' }}>Virtual Address:</span>
                              <span>start: {item.va_start}, range: {item.va_range?.join('→') || 'N/A'} (size: {item.va_size})</span>
                            </div>
                            
                            {item.subblocks?.length > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                                <span style={{ color: '#94a3b8' }}>Subblocks:</span>
                                <span>
                                  {item.subblocks.map((sb: string) => (
                                    <span key={sb} style={{ fontSize: '9px', background: '#1e293b', color: '#cbd5e1', padding: '1px 4px', borderRadius: '3px', marginLeft: '4px' }}>{sb}</span>
                                  ))}
                                </span>
                              </div>
                            )}

                            {item.next_subblocks?.length > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#94a3b8' }}>Next Subblocks:</span>
                                <span>
                                  {item.next_subblocks.map((sb: string) => (
                                    <span key={sb} style={{ fontSize: '9px', background: '#221639', color: '#db2777', padding: '1px 4px', borderRadius: '3px', marginLeft: '4px' }}>{sb}</span>
                                  ))}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}

          {/* Stage 3 Panel: Command Plans Tree View */}
          {activeStage === 'stage3' && stageData && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #1e293b', paddingBottom: '12px' }}>
                <FileJson size={16} style={{ color: '#a855f7' }} />
                <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>Command Execution Plans JSON Tree</h4>
              </div>

              <div
                className="json-viewer-wrap"
                style={{
                  background: '#080c14',
                  border: '1px solid #1e293b',
                  borderRadius: '10px',
                  padding: '20px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '13px'
                }}
              >
                <JsonView
                  data={stageData}
                  shouldExpandNode={allExpanded}
                  style={defaultStyles}
                />
              </div>
            </div>
          )}

        </div>
      )}

      {/* Hover Gantt block absolute tooltip */}
      {renderTooltip()}
    </div>
  );
}
