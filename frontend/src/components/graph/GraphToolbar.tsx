import { useState, useRef, useEffect } from 'react';
import { useGraphStore } from '../../stores/graphStore';
import { Search, Filter, Maximize2, Map, X, Settings } from 'lucide-react';



interface Props {
  onFitView: () => void;
  onToggleMinimap: () => void;
  minimapVisible: boolean;
}

export default function GraphToolbar({ onFitView, onToggleMinimap, minimapVisible }: Props) {
  const searchQuery = useGraphStore((s) => s.searchQuery);
  const opTypeFilter = useGraphStore((s) => s.opTypeFilter);
  const setSearchQuery = useGraphStore((s) => s.setSearchQuery);
  const setOpTypeFilter = useGraphStore((s) => s.setOpTypeFilter);
  const clearHighlight = useGraphStore((s) => s.clearHighlight);
  const subgraph = useGraphStore((s) => s.getActiveSubgraph());

  const opCount = subgraph?.operations.length ?? 0;
  const tensorCount = subgraph?.tensors.length ?? 0;

  const toggleTypeFilter = (type: string) => {
    if (opTypeFilter.includes(type)) {
      setOpTypeFilter(opTypeFilter.filter((t) => t !== type));
    } else {
      setOpTypeFilter([...opTypeFilter, type]);
    }
  };

  // Get all unique types in current subgraph
  const availableTypes = [...new Set(subgraph?.operations.map((o) => o.type) ?? [])].sort();
  const filterTypes = availableTypes;

  const showTensorsAsNodes = useGraphStore((s) => s.showTensorsAsNodes);
  const toggleTensorsAsNodes = useGraphStore((s) => s.toggleTensorsAsNodes);
  const showConstantTensors = useGraphStore((s) => s.showConstantTensors);
  const toggleConstantTensors = useGraphStore((s) => s.toggleConstantTensors);
  const orthogonalEdges = useGraphStore((s) => s.orthogonalEdges);
  const toggleOrthogonalEdges = useGraphStore((s) => s.toggleOrthogonalEdges);
  const autoFitView = useGraphStore((s) => s.autoFitView);
  const toggleAutoFitView = useGraphStore((s) => s.toggleAutoFitView);
  const highContrastColors = useGraphStore((s) => s.highContrastColors);
  const toggleHighContrastColors = useGraphStore((s) => s.toggleHighContrastColors);


  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setIsSettingsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="graph-toolbar">
      {/* Search */}
      <div className="search-box">
        <Search size={13} className="search-box__icon" />
        <input
          type="text"
          className="search-input"
          placeholder="Search ops, tensors…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            style={{ position: 'absolute', right: 6, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            <X size={12} />
          </button>
        )}
      </div>



      {/* Op type filter */}
      <Filter size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
      <div className="op-type-filter">
        {filterTypes.map((type) => (
          <button
            key={type}
            className={`filter-chip${opTypeFilter.includes(type) ? ' filter-chip--active' : ''}`}
            onClick={() => toggleTypeFilter(type)}
          >
            {type}
          </button>
        ))}
        {opTypeFilter.length > 0 && (
          <button
            className="filter-chip"
            onClick={() => setOpTypeFilter([])}
            style={{ color: 'var(--error)' }}
          >
            × Clear
          </button>
        )}
      </div>

      <div className="graph-toolbar__sep" />

      {/* Actions */}
      <button className="btn btn--sm btn--ghost" onClick={clearHighlight} title="Clear highlight">
        Clear HL
      </button>
      <button className="btn btn--sm btn--ghost" onClick={onFitView} title="Fit to view">
        <Maximize2 size={13} />
      </button>
      <button
        className={`btn btn--sm ${minimapVisible ? 'btn--secondary' : 'btn--ghost'}`}
        onClick={onToggleMinimap}
        title="Toggle minimap"
      >
        <Map size={13} />
      </button>

      <div className="graph-stats" style={{ marginRight: 'auto' }}>
        {opCount} ops · {tensorCount} tensors
      </div>

      <div className="graph-toolbar__sep" />

      {/* Settings Menu */}
      <div style={{ position: 'relative' }} ref={settingsRef}>
        <button
          className={`btn btn--sm ${isSettingsOpen ? 'btn--secondary' : 'btn--ghost'}`}
          onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          title="Graph Settings"
        >
          <Settings size={13} />
        </button>
        {isSettingsOpen && (
          <div style={{
            position: 'absolute', top: '100%', right: 0, marginTop: 4,
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 6, padding: '12px', boxShadow: 'var(--shadow-md)',
            zIndex: 100, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 180
          }}>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 2, textTransform: 'uppercase' }}>Layout</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={orthogonalEdges} onChange={toggleOrthogonalEdges} />
              Orthogonal Edges
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={autoFitView} onChange={toggleAutoFitView} />
              Auto Fit on Click
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={highContrastColors} onChange={toggleHighContrastColors} />
              High Contrast Colors
            </label>
            
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginTop: 8, marginBottom: 2, textTransform: 'uppercase' }}>Nodes & Edges</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={showTensorsAsNodes} onChange={toggleTensorsAsNodes} />
              Tensors as Nodes
            </label>
            {showTensorsAsNodes && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer', marginLeft: 20 }}>
                <input type="checkbox" checked={showConstantTensors} onChange={toggleConstantTensors} />
                Show Constants
              </label>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
