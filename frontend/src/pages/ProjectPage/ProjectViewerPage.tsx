import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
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
  FileJson,
  Sun,
  Moon,
  Code2
} from 'lucide-react';

import { getRoleColor, VIEWER_CONFIG, UI_THEME_DARK, UI_THEME_LIGHT } from '../../config';
import { useThemeStore } from '../../stores/themeStore';

export default function ProjectViewerPage() {
  const navigate = useNavigate();
  const project = useProjectStore((s) => s.project);
  const stages = useProjectStore((s) => s.stages);
  const activeStage = useProjectStore((s) => s.activeStage);
  const setActiveStage = useProjectStore((s) => s.setActiveStage);
  const activeLayer = useProjectStore((s) => s.activeLayer);
  const setActiveLayer = useProjectStore((s) => s.setActiveLayer);
  const setGraphData = useGraphStore((s) => s.setGraphData);

  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const UI_THEME = theme === 'dark' ? UI_THEME_DARK : UI_THEME_LIGHT;

  const [stageData, setStageData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stage 2 States
  const [selectedOp, setSelectedOp] = useState<string>('7');
  const [hoveredSlot, setHoveredSlot] = useState<any>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [zoomX, setZoomX] = useState<number>(VIEWER_CONFIG.gantt.defaultZoomX);
  const [zoomY, setZoomY] = useState<number>(VIEWER_CONFIG.gantt.defaultZoomY);
  const [visibleRoles, setVisibleRoles] = useState<Record<string, boolean>>({});
  const [isTensorLayoutsCollapsed, setIsTensorLayoutsCollapsed] = useState(false);
  const [stage2ViewMode, setStage2ViewMode] = useState<'gantt' | 'matrix'>('gantt');

  // Stage 3 States
  const [selectedLayerIdx, setSelectedLayerIdx] = useState<number>(0);
  const [stage3Tab, setStage3Tab] = useState<'flow' | 'dma' | 'compute' | 'raw'>('flow');

  // Sync selectedLayerIdx with activeLayer (Stage 3)
  useEffect(() => {
    if (activeStage === 'stage3' && stageData?.layer_command_plans) {
      const idx = stageData.layer_command_plans.findIndex(
        (plan: any) => (plan.layer_idx ?? -1) === activeLayer
      );
      if (idx !== -1 && selectedLayerIdx !== idx) {
        setSelectedLayerIdx(idx);
      }
    }
  }, [activeLayer, activeStage, stageData, selectedLayerIdx]);

  // Sync selectedOp with activeLayer (Stage 2)
  useEffect(() => {
    if (activeStage === 'stage2' && stageData?.layer_schedule_plans) {
      const keys = Object.keys(stageData.layer_schedule_plans);
      const target = String(activeLayer);
      if (keys.includes(target) && selectedOp !== target) {
        setSelectedOp(target);
      }
    }
  }, [activeLayer, activeStage, stageData, selectedOp]);

  const handleOpChange = (op: string) => {
    setSelectedOp(op);
    const num = parseInt(op, 10);
    if (!isNaN(num)) setActiveLayer(num);
  };

  const handleLayerIdxChange = (idx: number) => {
    setSelectedLayerIdx(idx);
    if (stageData?.layer_command_plans) {
      const plan = stageData.layer_command_plans[idx];
      if (plan && typeof plan.layer_idx === 'number') {
        setActiveLayer(plan.layer_idx);
      }
    }
  };

  // Helper mapping function for blocks
  const getBlockForRole = (role: string): string | null => {
    const upper = role.toUpperCase();
    if (upper.includes('CECFC') || upper.includes('CFC')) return 'CECFC';
    if (upper.includes('DMA')) return 'DMA';
    if (upper.includes('TM')) return 'TM';
    if (upper.includes('PVE')) return 'PVE';
    return null;
  };

  // Helper check methods for blocks
  const isBlockChecked = (block: string) => {
    const rolesInBlock = uniqueRoles.filter(role => getBlockForRole(role) === block);
    if (rolesInBlock.length === 0) return false;
    return rolesInBlock.every(role => visibleRoles[role] !== false);
  };

  const isBlockIndeterminate = (block: string) => {
    const rolesInBlock = uniqueRoles.filter(role => getBlockForRole(role) === block);
    if (rolesInBlock.length === 0) return false;
    const visibleCount = rolesInBlock.filter(role => visibleRoles[role] !== false).length;
    return visibleCount > 0 && visibleCount < rolesInBlock.length;
  };

  const handleBlockToggle = (block: string) => {
    const rolesInBlock = uniqueRoles.filter(role => getBlockForRole(role) === block);
    if (rolesInBlock.length === 0) return;
    const anyVisible = rolesInBlock.some(role => visibleRoles[role] !== false);
    setVisibleRoles(prev => {
      const next = { ...prev };
      rolesInBlock.forEach(role => {
        next[role] = !anyVisible;
      });
      return next;
    });
  };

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

  const availableBlocks = useMemo(() => {
    const blocks = new Set<string>();
    uniqueRoles.forEach(role => {
      const block = getBlockForRole(role);
      if (block) blocks.add(block);
    });
    return Array.from(blocks);
  }, [uniqueRoles]);

  // 1. Fetch stage content when activeStage changes
  useEffect(() => {
    if (!project || !activeStage) return;
    let cancelled = false;

    setIsLoading(true);
    setError(null);
    setStageData(null);

    const loadStage = async () => {
      try {
        const data = await api.getStageData(project.path, activeStage);
        if (cancelled) return;
        if (activeStage === 'stage0' || activeStage === 'stage1') {
          // Graph stages: set in graph store so <GraphPage /> shows it
          setGraphData(data, `${project.path}/${activeStage}/graph.json`);
        } else {
          // Scheduling / Command stages: set in local state
          setStageData(data);
          
          // Try to pre-select activeLayer if available
          if (activeStage === 'stage2' && data.layer_schedule_plans) {
            const keys = Object.keys(data.layer_schedule_plans);
            const target = String(activeLayer);
            if (keys.includes(target)) {
              setSelectedOp(target);
            } else if (keys.includes('7')) {
              setSelectedOp('7');
              setActiveLayer(7);
            } else if (keys.length > 0) {
              setSelectedOp(keys[0]);
              const num = parseInt(keys[0], 10);
              if (!isNaN(num)) setActiveLayer(num);
            }
          }

          if (activeStage === 'stage3') {
            const idx = data.layer_command_plans?.findIndex(
              (plan: any) => (plan.layer_idx ?? -1) === activeLayer
            );
            if (idx !== undefined && idx !== -1) {
              setSelectedLayerIdx(idx);
            } else {
              setSelectedLayerIdx(0);
              if (data.layer_command_plans?.length > 0) {
                const first = data.layer_command_plans[0];
                if (first && typeof first.layer_idx === 'number') {
                  setActiveLayer(first.layer_idx);
                }
              }
            }
            setStage3Tab('flow');
          }
        }
      } catch (err: any) {
        if (cancelled) return;
        console.error('Failed to load stage data:', err);
        setError(err.message || 'Failed to load stage data');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadStage();
    return () => { cancelled = true; };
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

  // Matrix view data: role x semaphore, cell = list of bank indices
  const matrixViewData = useMemo(() => {
    if (activeStage !== 'stage2' || !stageData?.layer_schedule_plans) return null;
    const plan = stageData.layer_schedule_plans[selectedOp];
    if (!plan?.bank_allocation) return null;

    const result: Record<string, {
      roles: string[];
      semaphores: number[];
      // subblockKey -> role -> semaphore -> bank_idx[]
      subblocks: Record<string, Record<string, Record<number, { bank_idx: number; slot: any }[]>>>;
    }> = {};

    for (const [modName, rawSlots] of Object.entries(plan.bank_allocation) as [string, any[]][]) {
      const slots = rawSlots.filter(s => visibleRoles[s.role] !== false);
      if (slots.length === 0) continue;

      const rolesSet = new Set<string>();
      const semsSet = new Set<number>();
      // subblock key grouping: join subblock_idx or use 'default'
      const subblockMap: Record<string, Record<string, Record<number, { bank_idx: number; slot: any }[]>>> = {};

      slots.forEach(s => {
        rolesSet.add(s.role);
        semsSet.add(s.semaphore);
        const sbKey = s.subblock_idx ? s.subblock_idx.join(',') : 'default';
        if (!subblockMap[sbKey]) subblockMap[sbKey] = {};
        if (!subblockMap[sbKey][s.role]) subblockMap[sbKey][s.role] = {};
        if (!subblockMap[sbKey][s.role][s.semaphore]) subblockMap[sbKey][s.role][s.semaphore] = [];
        subblockMap[sbKey][s.role][s.semaphore].push({ bank_idx: s.bank_idx, slot: s });
      });

      result[modName] = {
        roles: Array.from(rolesSet).sort(),
        semaphores: Array.from(semsSet).sort((a, b) => a - b),
        subblocks: subblockMap,
      };
    }
    return Object.keys(result).length > 0 ? result : null;
  }, [activeStage, stageData, selectedOp, visibleRoles]);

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
          color: UI_THEME.textLight,
          pointerEvents: 'none',
          fontFamily: 'var(--font-mono)',
          lineHeight: '1.4',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', borderBottom: '1px solid ' + UI_THEME.cardBorder, paddingBottom: '6px' }}>
          <span style={{ fontWeight: '700', color: getRoleColor(hoveredSlot.role) }}>{hoveredSlot.role}</span>
          <span style={{ background: '#1e293b', color: UI_THEME.textMuted, borderRadius: '4px', padding: '1px 6px', fontSize: '10px' }}>Slot #{hoveredSlot.bankslot_id}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '4px' }}>
          <span style={{ color: UI_THEME.textMuted }}>Bank Index:</span>
          <span>{hoveredSlot.bank_idx}</span>
          
          <span style={{ color: UI_THEME.textMuted }}>Semaphore:</span>
          <span style={{ color: UI_THEME.accentCyan, fontWeight: '600' }}>{hoveredSlot.semaphore} (spans {hoveredSlot.start} → {hoveredSlot.end})</span>
          
          <span style={{ color: UI_THEME.textMuted }}>Data Type:</span>
          <span>{hoveredSlot.data_type}</span>
          
          <span style={{ color: UI_THEME.textMuted }}>Size:</span>
          <span>{(hoveredSlot.size / 1024).toFixed(1)} kB ({hoveredSlot.size} B)</span>
          
          <span style={{ color: UI_THEME.textMuted }}>Tensor IDs:</span>
          <span style={{ color: '#10b981' }}>{hoveredSlot.tensor_idx?.join(', ') || 'N/A'}</span>

          {hoveredSlot.tcm_shape && (
            <>
              <span style={{ color: UI_THEME.textMuted }}>TCM Shape:</span>
              <span>[{hoveredSlot.tcm_shape.join('×')}]</span>
            </>
          )}

          {hoveredSlot.subblock_idx && (
            <>
              <span style={{ color: UI_THEME.textMuted }}>Subblock:</span>
              <span>[{hoveredSlot.subblock_idx.join(', ')}]</span>
            </>
          )}

          {hoveredSlot.va && Object.keys(hoveredSlot.va).length > 0 && (
            <>
              <span style={{ color: UI_THEME.textMuted }}>VA:</span>
              <span style={{ color: UI_THEME.accentAmber }}>
                {Object.entries(hoveredSlot.va).map(([k, v]) => `${k}:${v}`).join(', ')}
              </span>
            </>
          )}

          {/* axis_ranges from data_range */}
          {hoveredSlot.data_range && (
            <>
              <span style={{ color: UI_THEME.textMuted, gridColumn: '1/-1', borderTop: '1px solid #334155', marginTop: '6px', paddingTop: '6px', fontWeight: '700', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Data Range</span>
              {hoveredSlot.data_range.axis_ranges && Object.keys(hoveredSlot.data_range.axis_ranges).length > 0 && (
                <>
                  <span style={{ color: UI_THEME.textMuted }}>Axis Ranges:</span>
                  <span style={{ color: '#a78bfa', fontWeight: '600' }}>
                    {Object.entries(hoveredSlot.data_range.axis_ranges).map(([axis, range]: [string, any]) =>
                      `axis[${axis}]: [${Array.isArray(range) ? range.join(', ') : range}]`
                    ).join(' | ')}
                  </span>
                </>
              )}
              {hoveredSlot.data_range.flat_range && (
                <>
                  <span style={{ color: UI_THEME.textMuted }}>Flat Range:</span>
                  <span style={{ color: UI_THEME.accentAmber }}>[{hoveredSlot.data_range.flat_range.join(' ~ ')}]</span>
                </>
              )}
              {hoveredSlot.data_range.bit_length !== undefined && (
                <>
                  <span style={{ color: UI_THEME.textMuted }}>Bit Length:</span>
                  <span>{hoveredSlot.data_range.bit_length}</span>
                </>
              )}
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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: UI_THEME.background, color: UI_THEME.textMain, overflow: 'hidden' }}>
      
      {/* 1. Header showing project workspace path */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', borderBottom: '1px solid ' + UI_THEME.cardBorder, background: UI_THEME.cardBg }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '6px', background: `rgba(${parseInt(UI_THEME.accentCyan.slice(1,3),16)}, ${parseInt(UI_THEME.accentCyan.slice(3,5),16)}, ${parseInt(UI_THEME.accentCyan.slice(5,7),16)}, 0.1)`, borderRadius: '6px', color: UI_THEME.accentCyan }}>
            <Cpu size={18} />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: '700' }}>NPU Compiler Stage Viewer</div>
            <div style={{ fontSize: '11px', color: UI_THEME.textMuted, display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <span>Workspace:</span>
              <code style={{ background: UI_THEME.controlHoverBg, padding: '1px 6px', borderRadius: '4px', color: UI_THEME.textLight }}>{project.path}</code>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* 2. Top-level stage tabs */}
          <div style={{ display: 'flex', background: UI_THEME.tabOuterBg, padding: '4px', borderRadius: '8px', border: '1px solid ' + UI_THEME.tabOuterBorder }}>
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
                    background: isActive ? UI_THEME.tabActiveBg : 'transparent',
                    color: isActive ? UI_THEME.tabActiveText : exists ? UI_THEME.tabInactiveText : UI_THEME.tabDisabledText,
                    transition: 'all 0.2s',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: isActive ? `0 4px 10px -2px rgba(${parseInt(UI_THEME.tabActiveBg.slice(1,3),16)}, ${parseInt(UI_THEME.tabActiveBg.slice(3,5),16)}, ${parseInt(UI_THEME.tabActiveBg.slice(5,7),16)}, 0.4)` : 'none'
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

          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: UI_THEME.controlBg,
              border: '1px solid ' + UI_THEME.controlBorder,
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              color: UI_THEME.controlText,
              transition: 'all 0.2s',
            }}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </div>

      {/* 3. Loader & Errors */}
      {isLoading && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
          <div style={{ width: '32px', height: '32px', border: '3px solid rgba(255,255,255,0.05)', borderTop: '3px solid #38bdf8', borderRadius: '50%', animation: 'stage-spin 0.8s linear infinite' }} />
          <style dangerouslySetInnerHTML={{__html: `@keyframes stage-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}} />
          <div style={{ fontSize: '12px', color: UI_THEME.textMuted }}>Loading stage content…</div>
        </div>
      )}

      {error && !isLoading && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', color: '#f87171' }}>
          <span style={{ fontSize: '32px', marginBottom: '12px' }}>⚠</span>
          <div style={{ fontSize: '15px', fontWeight: '700' }}>Error Loading Stage</div>
          <p style={{ fontSize: '13px', color: UI_THEME.textLight, marginTop: '6px', maxWidth: '500px', textAlign: 'center', lineHeight: '1.5' }}>{error}</p>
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
          {activeStage === 'stage2' && stageData && stageData.layer_schedule_plans && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Op selector and basic info */}
              <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '24px', alignItems: 'start' }}>
                
                {/* Op selector card */}
                <div style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '10px', padding: '16px' }}>
                  <label htmlFor="op-select" style={{ fontSize: '11px', fontWeight: '700', color: UI_THEME.textMuted, textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                    Select Scheduled Op
                  </label>
                  <select
                    id="op-select"
                    value={selectedOp}
                    onChange={(e) => handleOpChange(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: UI_THEME.controlBg,
                      border: '1px solid ' + UI_THEME.controlBorder,
                      borderRadius: '6px',
                      color: UI_THEME.controlText,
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

                  <button
                    onClick={() => navigate('/code')}
                    style={{
                      width: '100%',
                      marginTop: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      padding: '8px 12px',
                      background: 'rgba(56, 189, 248, 0.1)',
                      border: '1px solid ' + UI_THEME.accentCyan,
                      borderRadius: '6px',
                      color: UI_THEME.accentCyan,
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      transition: 'all var(--transition)',
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.background = 'rgba(56, 189, 248, 0.18)';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.background = 'rgba(56, 189, 248, 0.1)';
                    }}
                  >
                    <Code2 size={13} />
                    Inspect C++ Kernel Code
                  </button>

                  <div style={{ marginTop: '16px', borderTop: '1px solid ' + UI_THEME.cardBorder, paddingTop: '16px', fontSize: '11px', color: UI_THEME.textMuted, lineHeight: '1.6' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Scheduler:</span>
                      <span style={{ color: UI_THEME.textLight, fontWeight: '600' }}>
                        {stageData.layer_schedule_plans?.[selectedOp]?.scheduler_names?.[selectedOp] || 'N/A'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Layer Index:</span>
                      <span style={{ color: UI_THEME.textLight, fontWeight: '600' }}>
                        {stageData.layer_schedule_plans?.[selectedOp]?.layer_idx ?? 'N/A'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Engine Cores (CE):</span>
                      <span style={{ color: UI_THEME.textLight, fontWeight: '600' }}>
                        {stageData.layer_schedule_plans?.[selectedOp]?.ce_num ?? 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Flags card */}
                {stageData.layer_schedule_plans?.[selectedOp]?.flags && Object.keys(stageData.layer_schedule_plans?.[selectedOp]?.flags || {}).length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
                    {Object.entries(stageData.layer_schedule_plans?.[selectedOp]?.flags || {}).map(([subOpKey, subOpFlags]: [string, any]) => (
                      <div key={subOpKey} style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '10px', padding: '16px' }}>
                        <div style={{ fontSize: '11px', fontWeight: '700', color: UI_THEME.textMuted, textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Info size={13} /> Scheduling Method Flags (Sub Op {subOpKey})
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                          {Object.entries(subOpFlags).map(([key, val]) => (
                            <div key={key} style={{ background: UI_THEME.controlBg, border: '1px solid ' + UI_THEME.controlBorder, borderRadius: '6px', padding: '8px 12px' }}>
                              <div style={{ fontSize: '10px', color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>{key}</div>
                              <div style={{ fontSize: '12px', fontWeight: '700', color: val === null || val === false ? UI_THEME.tabDisabledText : UI_THEME.accentCyan, marginTop: '4px' }}>
                                {val === null ? 'NULL' : typeof val === 'object' ? JSON.stringify(val) : String(val)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bank Allocation View */}
              {(bankAllocationTimeline && bankAllocationTimeline[Object.keys(bankAllocationTimeline)[0]]) || matrixViewData ? (
                <div style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '10px', padding: '20px', display: 'flex', flexDirection: 'column' }}>
                  
                  {/* Module header, View Toggle, Zoom Controls & Role legend */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid ' + UI_THEME.cardBorder, paddingBottom: '12px', marginBottom: '16px', gap: '12px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <TrendingUp size={16} style={{ color: UI_THEME.accentCyan }} />
                        <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>
                          Bank Allocation ({Object.keys(bankAllocationTimeline || matrixViewData || {})[0]})
                        </h4>
                      </div>

                      {/* View Mode Toggle */}
                      <div style={{ display: 'flex', background: UI_THEME.controlBg, borderRadius: '6px', border: '1px solid ' + UI_THEME.controlBorder, overflow: 'hidden' }}>
                        {([['gantt', '📊 Gantt (Bank × Sema)'], ['matrix', '🔲 Matrix (Role × Sema)']] as [string, string][]).map(([mode, label]) => (
                          <button
                            key={mode}
                            onClick={() => setStage2ViewMode(mode as 'gantt' | 'matrix')}
                            style={{
                              padding: '4px 10px',
                              fontSize: '10px',
                              fontWeight: '700',
                              border: 'none',
                              cursor: 'pointer',
                              background: stage2ViewMode === mode ? UI_THEME.accentCyan : 'transparent',
                              color: stage2ViewMode === mode ? '#000' : UI_THEME.textMuted,
                              transition: 'all 0.2s',
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {/* Zoom Controls (only for Gantt) */}
                      {stage2ViewMode === 'gantt' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: UI_THEME.controlBg, padding: '4px 8px', borderRadius: '6px', border: '1px solid ' + UI_THEME.controlBorder }}>
                          <span style={{ fontSize: '10px', fontWeight: '600', color: UI_THEME.textMuted }}>Width:</span>
                          <button onClick={() => setZoomX(prev => Math.max(VIEWER_CONFIG.gantt.minZoomX, prev - 25))} style={{ background: UI_THEME.controlHoverBg, border: 'none', color: UI_THEME.controlText, borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>-</button>
                          <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', minWidth: '32px', textAlign: 'center' }}>{zoomX}%</span>
                          <button onClick={() => setZoomX(prev => Math.min(VIEWER_CONFIG.gantt.maxZoomX, prev + 25))} style={{ background: UI_THEME.controlHoverBg, border: 'none', color: UI_THEME.controlText, borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>+</button>
                          
                          <div style={{ width: '1px', height: '12px', background: '#233150', margin: '0 4px' }} />

                          <span style={{ fontSize: '10px', fontWeight: '600', color: UI_THEME.textMuted }}>Height:</span>
                          <button onClick={() => setZoomY(prev => Math.max(VIEWER_CONFIG.gantt.minZoomY, prev - 2))} style={{ background: UI_THEME.controlHoverBg, border: 'none', color: UI_THEME.controlText, borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>-</button>
                          <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', minWidth: '32px', textAlign: 'center' }}>{zoomY}px</span>
                          <button onClick={() => setZoomY(prev => Math.min(VIEWER_CONFIG.gantt.maxZoomY, prev + 2))} style={{ background: UI_THEME.controlHoverBg, border: 'none', color: UI_THEME.controlText, borderRadius: '4px', padding: '2px 6px', cursor: 'pointer', fontSize: '10px', fontWeight: '700' }}>+</button>
                        </div>
                      )}
                    </div>

                    {/* Role Legends with Checkboxes */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                      {/* Block Level Controls */}
                      {availableBlocks.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderRight: '1px solid ' + UI_THEME.cardBorder, paddingRight: '12px', marginRight: '4px' }}>
                          <span style={{ fontSize: '10px', color: UI_THEME.textMuted, fontWeight: '700', marginRight: '4px' }}>Blocks:</span>
                          {availableBlocks.map((block) => {
                            const checked = isBlockChecked(block);
                            const indeterminate = isBlockIndeterminate(block);
                            return (
                              <label key={block} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#cbd5e1', cursor: 'pointer', userSelect: 'none' }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  ref={(el) => { if (el) el.indeterminate = indeterminate; }}
                                  onChange={() => handleBlockToggle(block)}
                                  style={{ cursor: 'pointer', accentColor: UI_THEME.accentCyan, margin: 0 }}
                                />
                                <span style={{ fontWeight: '700' }}>{block}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {/* Individual Roles */}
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
                  </div>

                  {/* ── GANTT VIEW ── */}
                  {stage2ViewMode === 'gantt' && bankAllocationTimeline && (
                    <div style={{ width: '100%', overflowX: 'auto', border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px', background: UI_THEME.background }}>
                      <div style={{ width: `${zoomX}%`, minWidth: '100%', padding: '12px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
                        {Object.entries(bankAllocationTimeline).map(([modName, modTimeline]: [string, any]) => {
                          const { maxSemaphore, checkpoints, bankLanes } = modTimeline;
                          const banks = Object.keys(bankLanes).map((k) => parseInt(k)).sort((a, b) => a - b);
                          const totalBanks = banks.length > 0 ? Math.max(...banks) + 1 : 16;
                          
                          // Group empty banks to represent as '...'
                          const renderItems: Array<{ type: 'bank'; idx: number } | { type: 'skip'; start: number; end: number }> = [];
                          let skipStart: number | null = null;

                          for (let i = 0; i < totalBanks; i++) {
                            const isEmpty = !bankLanes[i] || !bankLanes[i].slots || bankLanes[i].slots.length === 0;
                            if (isEmpty) {
                              if (skipStart === null) {
                                skipStart = i;
                              }
                            } else {
                              if (skipStart !== null) {
                                renderItems.push({ type: 'skip', start: skipStart, end: i - 1 });
                                skipStart = null;
                              }
                              renderItems.push({ type: 'bank', idx: i });
                            }
                          }
                          if (skipStart !== null) {
                            renderItems.push({ type: 'skip', start: skipStart, end: totalBanks - 1 });
                          }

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
                                          color: UI_THEME.textMuted,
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
                              <div style={{ display: 'flex', flexDirection: 'column', border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '6px', overflow: 'hidden', background: UI_THEME.background }}>
                                {renderItems.map((item) => {
                                  if (item.type === 'skip') {
                                    return (
                                      <div
                                        key={`skip-${item.start}-${item.end}`}
                                        style={{
                                          display: 'flex',
                                          borderBottom: '1px solid ' + UI_THEME.gridLine,
                                          height: '24px',
                                          alignItems: 'center',
                                          background: 'rgba(255, 255, 255, 0.02)'
                                        }}
                                      >
                                        <div
                                          style={{
                                            width: '80px',
                                            flexShrink: 0,
                                            background: UI_THEME.cardBg,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            borderRight: '1px solid #1e293b',
                                            fontSize: '10px',
                                            fontWeight: '600',
                                            color: UI_THEME.textMuted,
                                            height: '100%',
                                          }}
                                        >
                                          ...
                                        </div>
                                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', paddingLeft: '16px', color: UI_THEME.textMuted, fontSize: '10px', fontStyle: 'italic' }}>
                                          Banks #{item.start} ~ #{item.end} are empty
                                        </div>
                                      </div>
                                    );
                                  }

                                  const bIdx = item.idx;
                                  const bData = bankLanes[bIdx] || { slots: [], totalLanes: 1 };
                                  const rowHeight = bData.totalLanes * (zoomY + 4) + 4;

                                  return (
                                    <div
                                      key={bIdx}
                                      style={{
                                        display: 'flex',
                                        borderBottom: bIdx === totalBanks - 1 ? 'none' : '1px solid ' + UI_THEME.gridLine,
                                        minHeight: `${rowHeight}px`,
                                        alignItems: 'stretch',
                                      }}
                                    >
                                      {/* Bank label */}
                                      <div
                                        style={{
                                          width: '80px',
                                          flexShrink: 0,
                                          background: UI_THEME.cardBg,
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          borderRight: '1px solid #1e293b',
                                          fontSize: '10px',
                                          fontWeight: '600',
                                          color: UI_THEME.textMuted,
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
                                                borderLeft: '1px dashed ' + UI_THEME.gridLine,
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
                                                {`${slot.role} (${slot.start}~${slot.end})`}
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
                  )}

                  {/* ── MATRIX VIEW (Role × Semaphore) ── */}
                  {stage2ViewMode === 'matrix' && matrixViewData && (
                    <div style={{ overflowX: 'auto' }}>
                      {Object.entries(matrixViewData).map(([modName, modData]: [string, any]) => {
                        const { roles, subblocks } = modData;
                        // Sort subblock keys
                        const sbKeys = Object.keys(subblocks).sort();

                        return (
                          <div key={modName} style={{ marginBottom: '24px' }}>
                            <div style={{ fontSize: '11px', fontWeight: '700', color: UI_THEME.textMuted, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                              Module: {modName}
                            </div>

                            {sbKeys.map((sbKey, sbIdx) => {
                              const sbRoleMap = subblocks[sbKey];
                              // Use only semaphores that appear in this subblock
                              const sbSemaphores = Array.from(
                                new Set(roles.flatMap((r: string) => Object.keys(sbRoleMap[r] || {}).map(Number)))
                              ).sort((a: any, b: any) => Number(a) - Number(b)) as number[];

                              // alternating subtle bg per subblock
                              const sbBg = sbIdx % 2 === 0 ? 'rgba(56,189,248,0.03)' : 'rgba(168,85,247,0.03)';

                              return (
                                <div key={sbKey} style={{ marginBottom: '16px', border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px', overflow: 'hidden', background: sbBg }}>
                                  {/* Subblock label */}
                                  <div style={{ padding: '6px 12px', borderBottom: '1px solid ' + UI_THEME.cardBorder, fontSize: '10px', fontWeight: '700', color: UI_THEME.accentAmber, background: 'rgba(0,0,0,0.2)' }}>
                                    Subblock: [{sbKey}]
                                  </div>

                                  <div style={{ overflowX: 'auto' }}>
                                    <table style={{ borderCollapse: 'collapse', fontSize: '11px', width: '100%', minWidth: 'max-content' }}>
                                      <thead>
                                        <tr>
                                          {/* Role column header */}
                                          <th style={{
                                            position: 'sticky', left: 0, zIndex: 2,
                                            background: UI_THEME.cardBg,
                                            padding: '6px 14px',
                                            borderBottom: '2px solid ' + UI_THEME.cardBorder,
                                            borderRight: '2px solid ' + UI_THEME.cardBorder,
                                            fontSize: '10px', fontWeight: '700',
                                            color: UI_THEME.textMuted, textAlign: 'left',
                                            whiteSpace: 'nowrap',
                                          }}>
                                            Role \ Semaphore
                                          </th>
                                          {sbSemaphores.map((sem: number) => (
                                            <th key={sem} style={{
                                              padding: '6px 10px',
                                              borderBottom: '2px solid ' + UI_THEME.cardBorder,
                                              borderRight: '1px solid ' + UI_THEME.gridLine,
                                              fontSize: '10px', fontWeight: '700',
                                              color: UI_THEME.accentCyan,
                                              textAlign: 'center',
                                              background: UI_THEME.cardBg,
                                              whiteSpace: 'nowrap',
                                              fontFamily: 'var(--font-mono)',
                                            }}>
                                              {sem}
                                            </th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {roles.map((role: string, rIdx: number) => {
                                          const roleColor = getRoleColor(role);
                                          const roleMap = sbRoleMap[role] || {};
                                          return (
                                            <tr key={role} style={{ background: rIdx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                                              {/* Role label */}
                                              <td style={{
                                                position: 'sticky', left: 0, zIndex: 1,
                                                background: rIdx % 2 === 0 ? UI_THEME.cardBg : UI_THEME.background,
                                                padding: '6px 14px',
                                                borderRight: '2px solid ' + UI_THEME.cardBorder,
                                                borderBottom: '1px solid ' + UI_THEME.gridLine,
                                                fontWeight: '700',
                                                color: roleColor,
                                                fontSize: '10px',
                                                whiteSpace: 'nowrap',
                                              }}>
                                                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: roleColor, display: 'inline-block', flexShrink: 0 }} />
                                                  {role}
                                                </span>
                                              </td>
                                              {/* Cells */}
                                              {sbSemaphores.map((sem: number) => {
                                                const cells = roleMap[sem] || [];
                                                return (
                                                  <td key={sem} style={{
                                                    padding: '4px 6px',
                                                    borderRight: '1px solid ' + UI_THEME.gridLine,
                                                    borderBottom: '1px solid ' + UI_THEME.gridLine,
                                                    textAlign: 'center',
                                                    verticalAlign: 'middle',
                                                    minWidth: '48px',
                                                  }}>
                                                    {cells.length > 0 ? (
                                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px', justifyContent: 'center' }}>
                                                        {cells.map(({ bank_idx, slot }: any, ci: number) => (
                                                          <span
                                                            key={ci}
                                                            onMouseEnter={() => setHoveredSlot({ ...slot, start: 0, end: slot.semaphore })}
                                                            onMouseMove={(e) => setTooltipPos({ x: e.clientX, y: e.clientY })}
                                                            onMouseLeave={() => setHoveredSlot(null)}
                                                            style={{
                                                              display: 'inline-flex',
                                                              alignItems: 'center',
                                                              justifyContent: 'center',
                                                              minWidth: '22px',
                                                              height: '22px',
                                                              borderRadius: '4px',
                                                              background: `${roleColor}33`,
                                                              border: `1px solid ${roleColor}88`,
                                                              color: roleColor,
                                                              fontFamily: 'var(--font-mono)',
                                                              fontWeight: '800',
                                                              fontSize: '10px',
                                                              cursor: 'pointer',
                                                              transition: 'background 0.15s',
                                                            }}
                                                            onMouseOver={(e) => { e.currentTarget.style.background = `${roleColor}66`; }}
                                                            onMouseOut={(e) => { e.currentTarget.style.background = `${roleColor}33`; }}
                                                            title={`Bank #${bank_idx} | Role: ${slot.role} | Sema: ${sem}`}
                                                          >
                                                            B{bank_idx}
                                                          </span>
                                                        ))}
                                                      </div>
                                                    ) : (
                                                      <span style={{ color: UI_THEME.gridLine, fontSize: '10px' }}>—</span>
                                                    )}
                                                  </td>
                                                );
                                              })}
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '10px', padding: '32px', textAlign: 'center', color: UI_THEME.textMuted }}>
                  <HelpCircle size={32} style={{ opacity: 0.2, marginBottom: '8px' }} />
                  <div>No Bank Allocation data available for this operation.</div>
                </div>
              )}

              {/* Tensor layouts table */}
              {stageData.tensor_layouts && (
                <div style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '10px', padding: '20px' }}>
                  <div
                    onClick={() => setIsTensorLayoutsCollapsed(!isTensorLayoutsCollapsed)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderBottom: isTensorLayoutsCollapsed ? 'none' : '1px solid ' + UI_THEME.cardBorder,
                      paddingBottom: '12px',
                      marginBottom: isTensorLayoutsCollapsed ? '0' : '16px',
                      cursor: 'pointer',
                      userSelect: 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Database size={16} style={{ color: '#10b981' }} />
                      <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>Physical Tensor Layout Address Mapping</h4>
                    </div>
                    <span style={{ fontSize: '12px', color: UI_THEME.textMuted, marginLeft: 'auto' }}>
                      {isTensorLayoutsCollapsed ? '▶ Expand' : '▼ Collapse'}
                    </span>
                  </div>
                  
                  {!isTensorLayoutsCollapsed && (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left', color: UI_THEME.textLight }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid #233150', color: UI_THEME.textMuted, fontWeight: '600' }}>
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
                            <tr key={tId} style={{ borderBottom: '1px solid ' + UI_THEME.tableRowBorder, background: UI_THEME.background }} onMouseOver={(e) => e.currentTarget.style.background = UI_THEME.tableRowHoverBg} onMouseOut={(e) => e.currentTarget.style.background = UI_THEME.background}>
                              <td style={{ padding: '10px 12px', fontWeight: '700', color: UI_THEME.accentCyan }}>
                                Tensor #{tId}
                              </td>
                              <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                                {tData.sub_shapes?.map((s: number[]) => `[${s.join('×')}]`).join(', ') || '[]'}
                              </td>
                              <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: UI_THEME.accentAmber, fontWeight: '600' }}>
                                {tData.sub_pa?.map((pa: number) => `0x${pa.toString(16).toUpperCase()} (${pa})`).join(', ') || 'N/A'}
                              </td>
                              <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                                {tData.sub_sizes?.map((sz: number) => sz.toLocaleString()).join(', ') || '0'}
                              </td>
                              <td style={{ padding: '10px 12px', color: UI_THEME.textMuted }}>
                                {tData.sub_tensor_indices?.join(', ') || '0'}
                              </td>
                              <td style={{ padding: '10px 12px' }}>
                                <span style={{
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  background: tData.head_split ? `rgba(${parseInt(UI_THEME.accentRose.slice(1,3),16)}, ${parseInt(UI_THEME.accentRose.slice(3,5),16)}, ${parseInt(UI_THEME.accentRose.slice(5,7),16)}, 0.1)` : `rgba(${parseInt(UI_THEME.accentEmerald.slice(1,3),16)}, ${parseInt(UI_THEME.accentEmerald.slice(3,5),16)}, ${parseInt(UI_THEME.accentEmerald.slice(5,7),16)}, 0.1)`,
                                  color: tData.head_split ? UI_THEME.accentRose : '#34d399',
                                  fontSize: '10px',
                                  fontWeight: '600'
                                }}>
                                  {tData.head_split ? 'Split' : 'No'}
                                </span>
                              </td>
                              <td style={{ padding: '10px 12px', color: UI_THEME.textMuted }}>
                                {tData.spatial_axes?.join(', ') || 'None'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* MMU activation conditions */}
              {stageData.layer_mmu_infos?.[selectedOp] && (
                <div style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '10px', padding: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid ' + UI_THEME.cardBorder, paddingBottom: '12px', marginBottom: '16px' }}>
                    <Sliders size={16} style={{ color: UI_THEME.accentAmber }} />
                    <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>Layer MMU Activation Settings (Op {selectedOp})</h4>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                    {Object.entries(stageData.layer_mmu_infos[selectedOp]).map(([portName, items]: [string, any]) => (
                      <div key={portName} style={{ background: UI_THEME.background, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px', padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', borderBottom: '1px solid ' + UI_THEME.tableRowBorder, paddingBottom: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: '700', fontFamily: 'var(--font-mono)', color: UI_THEME.accentCyan }}>{portName}</span>
                          <span style={{ fontSize: '10px', background: '#1e293b', color: UI_THEME.textMuted, borderRadius: '4px', padding: '1px 6px' }}>
                            {items.length} condition{items.length > 1 ? 's' : ''}
                          </span>
                        </div>

                        {items.map((item: any, idx: number) => (
                          <div key={idx} style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: UI_THEME.textMuted }}>Data Type:</span>
                              <span style={{ fontWeight: '600', color: UI_THEME.textLight }}>{item.data_type}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: UI_THEME.textMuted }}>Bank Indices:</span>
                              <span style={{ color: '#10b981', fontWeight: '600' }}>[{item.bank_indices?.join(', ')}]</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: UI_THEME.textMuted }}>Lifetime (Sema):</span>
                              <span style={{ color: UI_THEME.accentAmber, fontWeight: '700' }}>{item.lifetime?.join(' → ')}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ color: UI_THEME.textMuted }}>Virtual Address:</span>
                              <span>start: {item.va_start}, range: {item.va_range?.join('→') || 'N/A'} (size: {item.va_size})</span>
                            </div>
                            
                            {item.subblocks?.length > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                                <span style={{ color: UI_THEME.textMuted }}>Subblocks:</span>
                                <span>
                                  {item.subblocks.map((sb: string) => (
                                    <span key={sb} style={{ fontSize: '9px', background: '#1e293b', color: UI_THEME.textLight, padding: '1px 4px', borderRadius: '3px', marginLeft: '4px' }}>{sb}</span>
                                  ))}
                                </span>
                              </div>
                            )}

                            {item.next_subblocks?.length > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: UI_THEME.textMuted }}>Next Subblocks:</span>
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

          {/* Stage 3 Panel: Command Visualization Dashboard */}
          {activeStage === 'stage3' && stageData && (() => {
            const layerPlans = stageData.layer_command_plans || [];
            const activePlan = layerPlans[selectedLayerIdx];

            return (
              <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {/* Header and Stats */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid ' + UI_THEME.cardBorder, paddingBottom: '12px', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FileJson size={16} style={{ color: '#a855f7' }} />
                    <h4 style={{ fontSize: '14px', fontWeight: '700', margin: 0 }}>Command Execution Plans Dashboard</h4>
                  </div>
                  {activePlan && (
                    <div style={{ display: 'flex', gap: '12px', fontSize: '11px', color: UI_THEME.textMuted }}>
                      <span>DMA Cmds: <strong style={{ color: UI_THEME.accentCyan }}>{activePlan.dma_cmds?.length || 0}</strong></span>
                      <span>Compute Cmds: <strong style={{ color: '#c084fc' }}>{activePlan.sub_cmds?.length || 0}</strong></span>
                      <span>Steps: <strong style={{ color: UI_THEME.accentAmber }}>{activePlan.steps?.length || 0}</strong></span>
                    </div>
                  )}
                </div>

                {/* Layer selector dropdown */}
                {layerPlans.length > 0 ? (
                  <div style={{ background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px', padding: '12px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <label htmlFor="layer-select" style={{ fontSize: '12px', fontWeight: '700', color: UI_THEME.textMuted }}>
                        Select Compiler Layer:
                      </label>
                      <select
                        id="layer-select"
                        value={selectedLayerIdx}
                        onChange={(e) => handleLayerIdxChange(parseInt(e.target.value))}
                        style={{
                          padding: '6px 12px',
                          background: UI_THEME.controlBg,
                          border: '1px solid ' + UI_THEME.controlBorder,
                          borderRadius: '6px',
                          color: UI_THEME.controlText,
                          fontSize: '13px',
                          fontWeight: '600',
                          outline: 'none',
                          cursor: 'pointer',
                          minWidth: '200px'
                        }}
                      >
                        {layerPlans.map((plan: any, idx: number) => (
                          <option key={idx} value={idx}>
                            Layer #{plan.layer_idx ?? idx} (DMA: {plan.dma_cmds?.length || 0}, Compute: {plan.sub_cmds?.length || 0})
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      onClick={() => navigate('/code')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 16px',
                        background: 'rgba(56, 189, 248, 0.1)',
                        border: '1px solid ' + UI_THEME.accentCyan,
                        borderRadius: '6px',
                        color: UI_THEME.accentCyan,
                        fontSize: '12px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        transition: 'all var(--transition)',
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.background = 'rgba(56, 189, 248, 0.18)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.background = 'rgba(56, 189, 248, 0.1)';
                      }}
                    >
                      <Code2 size={13} />
                      Inspect C++ Kernel Code (Layer {activeLayer})
                    </button>
                  </div>
                ) : (
                  <div style={{ padding: '20px', textAlign: 'center', color: UI_THEME.textMuted }}>
                    No Layer Command Plans available.
                  </div>
                )}

                {activePlan ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {/* Tabs inside selected Layer */}
                    <div style={{ display: 'flex', borderBottom: '1px solid ' + UI_THEME.cardBorder, gap: '16px', paddingBottom: '2px' }}>
                      {[
                        { id: 'flow', label: '📊 Overview & Flow' },
                        { id: 'dma', label: '🔌 DMA Commands' },
                        { id: 'compute', label: '⚙ Compute Commands' },
                        { id: 'raw', label: '📄 Raw JSON' }
                      ].map((t) => {
                        const isActive = stage3Tab === t.id;
                        return (
                          <button
                            key={t.id}
                            onClick={() => setStage3Tab(t.id as any)}
                            style={{
                              padding: '8px 4px',
                              background: 'transparent',
                              border: 'none',
                              borderBottom: isActive ? '2px solid ' + UI_THEME.accentCyan : '2px solid transparent',
                              color: isActive ? UI_THEME.accentCyan : UI_THEME.textMuted,
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              transition: 'all 0.2s'
                            }}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Tab contents */}
                    {stage3Tab === 'flow' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {activePlan.steps && activePlan.steps.length > 0 ? (
                          activePlan.steps.map((step: any) => {
                            const isDma = step.kind === 'dma';
                            let summaryText = '';
                            let detailBadge = '';

                            if (isDma) {
                              const dmaCmd = activePlan.dma_cmds?.[step.cmd_index];
                              if (dmaCmd) {
                                summaryText = dmaCmd.cmd_code_comment || dmaCmd.cmd_code_txt ||
                                  (typeof dmaCmd.cmd_code === 'string' ? dmaCmd.cmd_code : 'DMA Command');
                                detailBadge = dmaCmd.role || `DMA #${step.cmd_index}`;
                              } else {
                                summaryText = `DMA Command index ${step.cmd_index}`;
                                detailBadge = 'DMA';
                              }
                            } else {
                              const subCmd = activePlan.sub_cmds?.[step.cmd_index];
                              if (subCmd) {
                                const activeUnit = Object.entries(subCmd).find(
                                  ([k, v]) => k !== 'step_id' && k !== 'kind' && k !== 'cmd_index' && k !== '_comment1' && v !== null && (!Array.isArray(v) || v.length > 0)
                                );
                                if (activeUnit) {
                                  const [unitName, unitObj]: [string, any] = activeUnit;
                                  const opType = unitObj.payload?.op?.op_type || unitObj.comment || '';
                                  summaryText = unitObj.cmd_code || `${unitName} Command`;
                                  detailBadge = `${unitName} ${opType ? `(${opType})` : ''}`;
                                } else {
                                  summaryText = 'Compute Block Command';
                                  detailBadge = 'Compute';
                                }
                              } else {
                                summaryText = `Compute Command index ${step.cmd_index}`;
                                detailBadge = 'Compute';
                              }
                            }

                            return (
                              <div
                                key={step.step_id}
                                style={{
                                  background: UI_THEME.cardBg,
                                  border: '1px solid ' + UI_THEME.cardBorder,
                                  borderRadius: '8px',
                                  padding: '12px 16px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '8px'
                                }}
                              >
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', justifyContent: 'space-between' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span
                                      style={{
                                        fontSize: '10px',
                                        fontWeight: '700',
                                        background: isDma ? 'rgba(56, 189, 248, 0.15)' : 'rgba(168, 85, 247, 0.15)',
                                        color: isDma ? UI_THEME.accentCyan : '#c084fc',
                                        padding: '2px 8px',
                                        borderRadius: '4px',
                                        fontFamily: 'var(--font-mono)'
                                      }}
                                    >
                                      STEP #{step.step_id}
                                    </span>
                                    <span style={{ fontSize: '12px', fontWeight: '700', color: UI_THEME.textMain }}>
                                      {isDma ? 'DMA Transfer' : 'Compute Execution'}
                                    </span>
                                    <span
                                      style={{
                                        fontSize: '10px',
                                        background: 'rgba(255,255,255,0.04)',
                                        color: UI_THEME.textMuted,
                                        padding: '1px 6px',
                                        borderRadius: '3px',
                                        fontFamily: 'var(--font-mono)'
                                      }}
                                    >
                                      {detailBadge}
                                    </span>
                                  </div>

                                  {step.depends_on && step.depends_on.length > 0 && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                      <span style={{ fontSize: '10px', color: UI_THEME.textMuted }}>Depends on:</span>
                                      {step.depends_on.map((depId: number) => (
                                        <span
                                          key={depId}
                                          style={{
                                            fontSize: '9px',
                                            fontWeight: '600',
                                            background: 'rgba(248, 113, 113, 0.1)',
                                            color: '#f87171',
                                            border: '1px solid rgba(248, 113, 113, 0.2)',
                                            padding: '1px 4px',
                                            borderRadius: '3px'
                                          }}
                                        >
                                          Step #{depId}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div
                                  style={{
                                    background: 'rgba(0,0,0,0.15)',
                                    border: '1px solid rgba(255,255,255,0.02)',
                                    borderRadius: '4px',
                                    padding: '8px 12px',
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '11px',
                                    color: UI_THEME.textLight,
                                    wordBreak: 'break-all'
                                  }}
                                >
                                  {summaryText}
                                </div>

                                {((step.wait_events && step.wait_events.length > 0) || (step.signal_events && step.signal_events.length > 0)) && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '10px', marginTop: '2px' }}>
                                    {step.wait_events && step.wait_events.length > 0 && (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <span style={{ color: UI_THEME.textMuted }}>Wait Events:</span>
                                        <span style={{ color: UI_THEME.accentAmber, fontWeight: '700' }}>[{step.wait_events.join(', ')}]</span>
                                      </div>
                                    )}
                                    {step.signal_events && step.signal_events.length > 0 && (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <span style={{ color: UI_THEME.textMuted }}>Signal Events:</span>
                                        <span style={{ color: UI_THEME.accentEmerald, fontWeight: '700' }}>[{step.signal_events.join(', ')}]</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <div style={{ padding: '24px', textAlign: 'center', color: UI_THEME.textMuted, background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px' }}>
                            No execution steps defined in this layer.
                          </div>
                        )}
                      </div>
                    )}

                    {stage3Tab === 'dma' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {activePlan.dma_cmds && activePlan.dma_cmds.length > 0 ? (
                          <div style={{ overflowX: 'auto', border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '10px', background: UI_THEME.background }}>
                            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '11px', minWidth: '900px' }}>
                              <thead>
                                <tr style={{ background: UI_THEME.cardBg, borderBottom: '2px solid ' + UI_THEME.cardBorder }}>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>#</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>Slot</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>Bank</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>Role</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>Sema ID / Bit</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>DDR Offset</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>TCM Addr</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>WH / C</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left', whiteSpace: 'nowrap' }}>Mode</th>
                                  <th style={{ padding: '8px 12px', color: UI_THEME.textMuted, fontWeight: '700', textAlign: 'left' }}>Comment</th>
                                </tr>
                              </thead>
                              <tbody>
                                {activePlan.dma_cmds.map((cmd: any, idx: number) => {
                                  const codeObj = typeof cmd.cmd_code === 'object' && cmd.cmd_code !== null ? cmd.cmd_code : null;
                                  const roleColor = getRoleColor(cmd.role || '');
                                  const rowBg = idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)';
                                  return (
                                    <tr
                                      key={idx}
                                      style={{ borderBottom: '1px solid ' + UI_THEME.gridLine, background: rowBg }}
                                      onMouseOver={(e) => e.currentTarget.style.background = 'rgba(56,189,248,0.05)'}
                                      onMouseOut={(e) => e.currentTarget.style.background = rowBg}
                                    >
                                      <td style={{ padding: '7px 12px', color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)' }}>{idx}</td>
                                      <td style={{ padding: '7px 12px', fontFamily: 'var(--font-mono)', color: UI_THEME.textLight }}>#{cmd.bankslot_id ?? idx}</td>
                                      <td style={{ padding: '7px 12px', fontFamily: 'var(--font-mono)', color: UI_THEME.textLight }}>#{cmd.bank_idx ?? '—'}</td>
                                      <td style={{ padding: '7px 12px' }}>
                                        <span style={{ fontSize: '10px', fontWeight: '700', color: roleColor, background: `${roleColor}22`, padding: '2px 7px', borderRadius: '4px', whiteSpace: 'nowrap' }}>
                                          {cmd.role || '—'}
                                        </span>
                                      </td>
                                      <td style={{ padding: '7px 12px', fontFamily: 'var(--font-mono)', color: '#f59e0b', fontWeight: '600', whiteSpace: 'nowrap' }}>
                                        {cmd.cmd_sema_id != null ? `#${cmd.cmd_sema_id}` : '—'}
                                        {cmd.cmd_sema_bit ? ` / ${cmd.cmd_sema_bit}` : ''}
                                      </td>
                                      <td style={{ padding: '7px 12px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: UI_THEME.accentCyan, maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                        title={codeObj?.ddr_offset ?? '—'}>
                                        {codeObj?.ddr_offset ?? '—'}
                                      </td>
                                      <td style={{ padding: '7px 12px', fontFamily: 'var(--font-mono)', color: UI_THEME.accentAmber }}>
                                        {codeObj?.tcm_addr != null ? `0x${codeObj.tcm_addr.toString(16).toUpperCase()}` : '—'}
                                      </td>
                                      <td style={{ padding: '7px 12px', fontFamily: 'var(--font-mono)', color: UI_THEME.textLight }}>
                                        {codeObj ? `${codeObj.wh ?? '—'} / ${codeObj.c ?? '—'}` : '—'}
                                      </td>
                                      <td style={{ padding: '7px 12px', fontFamily: 'var(--font-mono)', color: UI_THEME.textMuted }}>
                                        {codeObj?.mode ?? '—'}
                                      </td>
                                      <td style={{ padding: '7px 12px', color: UI_THEME.textMuted, fontStyle: 'italic', fontSize: '10px', maxWidth: '280px' }}>
                                        <span title={cmd.cmd_code_comment ?? ''}>
                                          {cmd.cmd_code_comment ?? (cmd.cmd_code_txt ? cmd.cmd_code_txt.slice(0, 60) + '…' : '—')}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div style={{ padding: '24px', textAlign: 'center', color: UI_THEME.textMuted, background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px' }}>
                            No DMA commands in this layer.
                          </div>
                        )}
                      </div>
                    )}



                    {stage3Tab === 'compute' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        {activePlan.sub_cmds && activePlan.sub_cmds.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            {activePlan.sub_cmds.map((sub: any, idx: number) => {
                              const units = Object.entries(sub).filter(
                                ([k, v]) => k !== 'step_id' && k !== 'kind' && k !== 'cmd_index' && k !== '_comment1' && v !== null && (!Array.isArray(v) || (v as any[]).length > 0)
                              );

                              if (units.length === 0) return null;

                              return (
                                <div
                                  key={idx}
                                  style={{
                                    background: UI_THEME.cardBg,
                                    border: '1px solid ' + UI_THEME.cardBorder,
                                    borderRadius: '10px',
                                    overflow: 'hidden',
                                  }}
                                >
                                  {/* Header */}
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', background: 'rgba(168,85,247,0.07)', borderBottom: '1px solid ' + UI_THEME.cardBorder }}>
                                    <span style={{ fontSize: '10px', fontWeight: '700', background: 'rgba(168,85,247,0.2)', color: '#c084fc', padding: '2px 8px', borderRadius: '4px', fontFamily: 'var(--font-mono)' }}>
                                      SUB CMD #{idx}
                                    </span>
                                    {sub._comment1 && (
                                      <span style={{ fontSize: '11px', color: UI_THEME.textMuted, fontStyle: 'italic' }}>{sub._comment1}</span>
                                    )}
                                  </div>

                                  <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                    {units.map(([unitName, unitData]: [string, any]) => {
                                      const items = Array.isArray(unitData) ? unitData : [unitData];
                                      return items.map((unit: any, subIdx: number) => {
                                        const payload = unit.payload;
                                        const op = payload?.op;
                                        const tensors = payload?.tensors;
                                        const addrs = payload?.addrs;

                                        return (
                                          <div
                                            key={`${unitName}-${subIdx}`}
                                            style={{ border: '1px solid rgba(168,85,247,0.2)', borderRadius: '8px', overflow: 'hidden' }}
                                          >
                                            {/* Unit Header */}
                                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '8px 14px', background: 'rgba(0,0,0,0.2)', borderBottom: '1px solid rgba(168,85,247,0.15)' }}>
                                              <span style={{ fontSize: '10px', fontWeight: '800', background: 'rgba(168,85,247,0.2)', color: '#c084fc', padding: '2px 6px', borderRadius: '3px', textTransform: 'uppercase' }}>
                                                {unitName}
                                              </span>
                                              {unit.comment && (
                                                <span style={{ fontSize: '11px', color: UI_THEME.textMuted, fontStyle: 'italic' }}>({unit.comment})</span>
                                              )}
                                              {op?.op_type && (
                                                <span style={{ fontSize: '11px', fontWeight: '700', color: UI_THEME.accentCyan, background: 'rgba(56,189,248,0.1)', padding: '1px 8px', borderRadius: '4px' }}>
                                                  {op.op_type}
                                                </span>
                                              )}
                                              {op?.fused_activation_type && op.fused_activation_type !== '' && (
                                                <span style={{ fontSize: '10px', color: '#4ade80', background: 'rgba(74,222,128,0.1)', padding: '1px 6px', borderRadius: '4px' }}>
                                                  Act: {op.fused_activation_type}
                                                </span>
                                              )}
                                            </div>

                                            <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                              {/* Tensors (IFM/OFM/WGT shapes/addrs) */}
                                              {tensors && Object.keys(tensors).length > 0 && (
                                                <div>
                                                  <div style={{ fontSize: '10px', fontWeight: '700', color: UI_THEME.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>Tensors</div>
                                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '6px' }}>
                                                    {Object.entries(tensors).map(([tname, tval]: [string, any]) => (
                                                      <div key={tname} style={{ background: 'rgba(0,0,0,0.15)', borderRadius: '5px', padding: '6px 10px', fontSize: '11px', border: '1px solid rgba(255,255,255,0.04)' }}>
                                                        <div style={{ color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)', fontSize: '10px', marginBottom: '3px' }}>{tname}</div>
                                                        <div style={{ color: UI_THEME.accentCyan, fontFamily: 'var(--font-mono)', fontWeight: '600', wordBreak: 'break-all', fontSize: '10px' }}>
                                                          {typeof tval === 'object' ? JSON.stringify(tval) : String(tval)}
                                                        </div>
                                                      </div>
                                                    ))}
                                                  </div>
                                                </div>
                                              )}

                                              {/* Addresses */}
                                              {addrs && Object.keys(addrs).length > 0 && (
                                                <div>
                                                  <div style={{ fontSize: '10px', fontWeight: '700', color: UI_THEME.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>Addresses</div>
                                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '6px' }}>
                                                    {Object.entries(addrs).map(([aname, aval]: [string, any]) => (
                                                      <div key={aname} style={{ background: 'rgba(245,158,11,0.06)', borderRadius: '5px', padding: '6px 10px', fontSize: '11px', border: '1px solid rgba(245,158,11,0.15)' }}>
                                                        <div style={{ color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)', fontSize: '10px', marginBottom: '3px' }}>{aname}</div>
                                                        <div style={{ color: UI_THEME.accentAmber, fontFamily: 'var(--font-mono)', fontWeight: '600', fontSize: '10px' }}>
                                                          {typeof aval === 'number' ? `0x${aval.toString(16).toUpperCase()} (${aval})` : String(aval)}
                                                        </div>
                                                      </div>
                                                    ))}
                                                  </div>
                                                </div>
                                              )}

                                              {/* Op fields grouped */}
                                              {op && (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                  {/* Kernel */}
                                                  {op.kernel && (
                                                    <div style={{ background: 'rgba(56,189,248,0.04)', borderRadius: '6px', padding: '10px 12px', border: '1px solid rgba(56,189,248,0.12)' }}>
                                                      <div style={{ fontSize: '10px', fontWeight: '700', color: UI_THEME.accentCyan, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Kernel</div>
                                                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '5px' }}>
                                                        {Object.entries(op.kernel).map(([kk, kv]) => (
                                                          <div key={kk} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', background: 'rgba(0,0,0,0.15)', borderRadius: '4px', fontSize: '10px' }}>
                                                            <span style={{ color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)' }}>{kk}</span>
                                                            <span style={{ color: UI_THEME.textLight, fontWeight: '600', fontFamily: 'var(--font-mono)' }}>{String(kv)}</span>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    </div>
                                                  )}

                                                  {/* Sema */}
                                                  {op.sema && (
                                                    <div style={{ background: 'rgba(245,158,11,0.04)', borderRadius: '6px', padding: '10px 12px', border: '1px solid rgba(245,158,11,0.12)' }}>
                                                      <div style={{ fontSize: '10px', fontWeight: '700', color: UI_THEME.accentAmber, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Semaphore</div>
                                                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '5px' }}>
                                                        {Object.entries(op.sema).map(([sk, sv]) => (
                                                          <div key={sk} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', background: 'rgba(0,0,0,0.15)', borderRadius: '4px', fontSize: '10px' }}>
                                                            <span style={{ color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)' }}>{sk}</span>
                                                            <span style={{ color: sv ? UI_THEME.accentAmber : UI_THEME.textMuted, fontWeight: '600', fontFamily: 'var(--font-mono)' }}>{String(sv)}</span>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    </div>
                                                  )}

                                                  {/* CFC */}
                                                  {op.cfc && (
                                                    <div style={{ background: 'rgba(168,85,247,0.04)', borderRadius: '6px', padding: '10px 12px', border: '1px solid rgba(168,85,247,0.12)' }}>
                                                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#c084fc', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>CFC</div>
                                                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '5px' }}>
                                                        {Object.entries(op.cfc).map(([ck, cv]) => (
                                                          <div key={ck} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', background: 'rgba(0,0,0,0.15)', borderRadius: '4px', fontSize: '10px' }}>
                                                            <span style={{ color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)' }}>{ck}</span>
                                                            <span style={{ color: cv === 'bypass' || cv === 0 ? UI_THEME.textMuted : '#c084fc', fontWeight: '600', fontFamily: 'var(--font-mono)' }}>{String(cv)}</span>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    </div>
                                                  )}

                                                  {/* Broadcast */}
                                                  {op.broadcast && Object.values(op.broadcast).some((v: any) => v !== 0) && (
                                                    <div style={{ background: 'rgba(16,185,129,0.04)', borderRadius: '6px', padding: '10px 12px', border: '1px solid rgba(16,185,129,0.12)' }}>
                                                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#34d399', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Broadcast</div>
                                                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '5px' }}>
                                                        {Object.entries(op.broadcast).map(([bk, bv]) => (
                                                          <div key={bk} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', background: 'rgba(0,0,0,0.15)', borderRadius: '4px', fontSize: '10px' }}>
                                                            <span style={{ color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)' }}>{bk}</span>
                                                            <span style={{ color: bv ? '#34d399' : UI_THEME.textMuted, fontWeight: '600', fontFamily: 'var(--font-mono)' }}>{String(bv)}</span>
                                                          </div>
                                                        ))}
                                                      </div>
                                                    </div>
                                                  )}

                                                  {/* Other op fields (scalar) */}
                                                  {(() => {
                                                    const skip = new Set(['op_type', 'fused_activation_type', 'kernel', 'sema', 'cfc', 'broadcast', 'funct_mask']);
                                                    const scalarEntries = Object.entries(op).filter(([k, v]) => !skip.has(k) && typeof v !== 'object');
                                                    if (scalarEntries.length === 0) return null;
                                                    return (
                                                      <div style={{ background: 'rgba(0,0,0,0.1)', borderRadius: '6px', padding: '10px 12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                                        <div style={{ fontSize: '10px', fontWeight: '700', color: UI_THEME.textMuted, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Other Settings</div>
                                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '5px' }}>
                                                          {scalarEntries.map(([ek, ev]) => (
                                                            <div key={ek} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 7px', background: 'rgba(0,0,0,0.15)', borderRadius: '4px', fontSize: '10px' }}>
                                                              <span style={{ color: UI_THEME.textMuted, fontFamily: 'var(--font-mono)' }}>{ek}</span>
                                                              <span style={{ color: ev === 0 || ev === '' ? UI_THEME.textMuted : UI_THEME.textLight, fontWeight: '600', fontFamily: 'var(--font-mono)' }}>{String(ev)}</span>
                                                            </div>
                                                          ))}
                                                        </div>
                                                      </div>
                                                    );
                                                  })()}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      });
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div style={{ padding: '24px', textAlign: 'center', color: UI_THEME.textMuted, background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px' }}>
                            No computation sub-commands in this layer.
                          </div>
                        )}
                      </div>
                    )}

                    {stage3Tab === 'raw' && (
                      <div
                        className="json-viewer-wrap"
                        style={{
                          background: UI_THEME.background,
                          border: '1px solid ' + UI_THEME.cardBorder,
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
                    )}

                  </div>
                ) : (
                  <div style={{ padding: '24px', textAlign: 'center', color: UI_THEME.textMuted, background: UI_THEME.cardBg, border: '1px solid ' + UI_THEME.cardBorder, borderRadius: '8px' }}>
                    Select a layer to view details.
                  </div>
                )}

              </div>
            );
          })()}

        </div>
      )}

      {/* Hover Gantt block absolute tooltip */}
      {renderTooltip()}
    </div>
  );
}
