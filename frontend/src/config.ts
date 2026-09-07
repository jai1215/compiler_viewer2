// NPU Compiler Viewer Color Scheme and Layout Configuration

export const UI_THEME_DARK = {
  background: '#090d16',       // main page background
  cardBg: '#0d1321',           // cards, panels, and table headers background
  cardBorder: '#1e293b',       // card borders
  cardHeaderBorder: '#1e293b',
  textMain: '#f8fafc',         // main body text color
  textLight: '#cbd5e1',        // code block or secondary text
  textMuted: '#94a3b8',        // secondary/muted labels text color
  
  // Tabs styling
  tabOuterBg: '#131c31',
  tabOuterBorder: '#233150',
  tabActiveBg: '#38bdf8',
  tabActiveText: '#0f172a',
  tabInactiveText: '#94a3b8',
  tabDisabledText: '#475569',

  // Interactive controls (dropdowns, inputs, zoom buttons)
  controlBg: '#131c31',
  controlBorder: '#233150',
  controlHoverBg: '#1e293b',
  controlText: '#ffffff',
  
  // Grid and Table styling
  gridLine: '#111a2e',
  tableHeaderColor: '#94a3b8',
  tableHeaderBorder: '#233150',
  tableRowBorder: '#111a2e',
  tableRowHoverBg: '#0e172a',
  
  // Accents and statuses
  accentCyan: '#38bdf8',
  accentEmerald: '#10b981',
  accentAmber: '#fbbf24',
  accentRose: '#f87171',
};

export const UI_THEME_LIGHT = {
  background: '#f8fafc',
  cardBg: '#ffffff',
  cardBorder: '#e2e8f0',
  cardHeaderBorder: '#e2e8f0',
  textMain: '#0f172a',
  textLight: '#334155',
  textMuted: '#64748b',
  tabOuterBg: '#f1f5f9',
  tabOuterBorder: '#cbd5e1',
  tabActiveBg: '#0284c7',
  tabActiveText: '#ffffff',
  tabInactiveText: '#64748b',
  tabDisabledText: '#cbd5e1',
  controlBg: '#ffffff',
  controlBorder: '#cbd5e1',
  controlHoverBg: '#f1f5f9',
  controlText: '#0f172a',
  gridLine: '#f1f5f9',
  tableHeaderColor: '#64748b',
  tableHeaderBorder: '#cbd5e1',
  tableRowBorder: '#e2e8f0',
  tableRowHoverBg: '#f8fafc',
  accentCyan: '#0284c7',
  accentEmerald: '#059669',
  accentAmber: '#d97706',
  accentRose: '#e11d48',
};

export const VIEWER_CONFIG = {
  // Gantt chart default values and limits
  gantt: {
    defaultZoomX: 100,
    defaultZoomY: 16,
    minZoomX: 50,
    maxZoomX: 400,
    minZoomY: 10,
    maxZoomY: 40,
  },
};

// Bank Allocation Timeline (Stage 2) Color Scheme
export const ROLE_COLORS: Record<string, string> = {
  // Cool colors for DMA operations (data transfers)
  PARAM_DMA: '#2563eb', // Indigo-blue
  IF0_DMA: '#4f46e5',   // Indigo
  WT_DMA: '#7c3aed',    // Purple
  OF0_DMA: '#0891b2',   // Cyan
  
  // Warm colors for CFC / CECFC operations (computations)
  PARAM_CFC: '#f97316',  // Orange
  IF0_CECFC: '#10b981',  // Emerald
  WT_CECFC: '#eab308',  // Yellow
  OF0_CECFC: '#ef4444',  // Red
};

// Fallback color mapper for Stage 2 roles
export function getRoleColor(role: string): string {
  if (ROLE_COLORS[role]) return ROLE_COLORS[role];
  if (role.toUpperCase().includes('DMA')) return '#3b82f6'; // default DMA blue
  return '#f43f5e'; // default CFC/CECFC rose
}

// Op type color coding for Graph Canvas (Stage 0 & 1 & standard Graph Viewer)
export { OP_TYPE_COLORS, getOpColor } from './features/graph-viewer/colors';
