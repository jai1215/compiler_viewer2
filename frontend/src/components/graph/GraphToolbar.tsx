import { useState, useRef, useEffect } from 'react';
import { useGraphStore } from '../../stores/graphStore';
import { Search, Filter, Maximize2, Map, X, Settings, Layers } from 'lucide-react';

import type { EdgeRoutingMode } from '../../types/graph';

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
  const layerCount = subgraph?.layers?.length ?? 0;

  const toggleTypeFilter = (type: string) => {
    if (opTypeFilter.includes(type)) {
      setOpTypeFilter(opTypeFilter.filter((t) => t !== type));
    } else {
      setOpTypeFilter([...opTypeFilter, type]);
    }
  };

  const availableTypes = [...new Set(subgraph?.operations.map((o) => o.type) ?? [])].sort();
  const filterTypes = availableTypes;

  const showTensorsAsNodes = useGraphStore((s) => s.showTensorsAsNodes);
  const toggleTensorsAsNodes = useGraphStore((s) => s.toggleTensorsAsNodes);
  const showConstantTensors = useGraphStore((s) => s.showConstantTensors);
  const toggleConstantTensors = useGraphStore((s) => s.toggleConstantTensors);
  const edgeRoutingMode = useGraphStore((s) => s.edgeRoutingMode);
  const setEdgeRoutingMode = useGraphStore((s) => s.setEdgeRoutingMode);
  const autoFitView = useGraphStore((s) => s.autoFitView);
  const toggleAutoFitView = useGraphStore((s) => s.toggleAutoFitView);
  const highContrastColors = useGraphStore((s) => s.highContrastColors);
  const toggleHighContrastColors = useGraphStore((s) => s.toggleHighContrastColors);
  const showLayers = useGraphStore((s) => s.showLayers);
  const toggleLayers = useGraphStore((s) => s.toggleLayers);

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

      {layerCount > 0 && (
        <button
          className={`btn btn--sm ${showLayers ? 'btn--secondary' : 'btn--ghost'}`}
          onClick={toggleLayers}
          title="Toggle Layer Frames (Dashed Border)"
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          <Layers size={13} /> Layers
        </button>
      )}

      <div className="graph-stats" style={{ marginRight: 'auto' }}>
        {opCount} ops · {tensorCount} tensors{layerCount > 0 ? ` · ${layerCount} layers` : ''}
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
            zIndex: 100, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 210
          }}>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 2, textTransform: 'uppercase' }}>Layout & Frames</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={showLayers} onChange={toggleLayers} />
              Show Layer Dashed Borders
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: 4 }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Edge Routing Mode</div>
              <select
                value={edgeRoutingMode}
                onChange={(e) => setEdgeRoutingMode(e.target.value as EdgeRoutingMode)}
                style={{
                  fontSize: '12px',
                  padding: '4px 6px',
                  borderRadius: '4px',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
              >
                <option value="dynamic-elk">Dynamic ELK Bends (Move with Node)</option>
                <option value="step">Orthogonal Step (Live Lines)</option>
                <option value="bezier">Smooth Bezier Curves</option>
                <option value="straight">Direct Straight Lines</option>
              </select>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer', marginTop: 4 }}>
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
