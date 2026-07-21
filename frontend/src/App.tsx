import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react';
import Header from './layout/Header';
import MainMenu from './layout/MainMenu';
import DetailPanel from './layout/DetailPanel';
import ProjectPage from './pages/ProjectPage';
import GraphPage from './pages/GraphPage';
import TensorPage from './pages/TensorPage';
import ComingSoonPage from './pages/ComingSoonPage';
import AccessLogPage from './pages/AccessLogPage';
import { useLayoutStore } from './stores/layoutStore';

export default function App() {
  const isLeftMenuOpen = useLayoutStore((s) => s.isLeftMenuOpen);
  const isRightPanelOpen = useLayoutStore((s) => s.isRightPanelOpen);
  const toggleLeftMenu = useLayoutStore((s) => s.toggleLeftMenu);
  const toggleRightPanel = useLayoutStore((s) => s.toggleRightPanel);

  const leftWidth = isLeftMenuOpen ? 'var(--sidebar-width)' : '0px';
  const rightWidth = isRightPanelOpen ? 'var(--detail-width)' : '0px';

  return (
    <BrowserRouter>
      <div
        className="app-shell"
        style={{
          gridTemplateColumns: `${leftWidth} 1fr ${rightWidth}`,
        }}
      >
        <Header />
        <MainMenu />

        <main className="app-content" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>
          {!isLeftMenuOpen && (
            <button
              className="floating-panel-btn floating-panel-btn--left"
              onClick={toggleLeftMenu}
              title="왼쪽 메뉴 펼치기 (Expand Left Menu)"
            >
              <PanelLeftOpen size={15} />
              <span style={{ fontSize: '11px', fontWeight: 600 }}>Menu</span>
            </button>
          )}

          {!isRightPanelOpen && (
            <button
              className="floating-panel-btn floating-panel-btn--right"
              onClick={toggleRightPanel}
              title="오른쪽 Detail 패널 펼치기 (Expand Right Panel)"
            >
              <span style={{ fontSize: '11px', fontWeight: 600 }}>Detail</span>
              <PanelRightOpen size={15} />
            </button>
          )}

          <Routes>
            <Route path="/" element={<Navigate to="/project" replace />} />
            <Route path="/project" element={<ProjectPage />} />
            <Route path="/logs" element={<AccessLogPage />} />
            <Route path="/project/summary" element={
              <ComingSoonPage
                title="Project Summary"
                description="Overview of all artifacts in the current project."
                icon="📋"
              />
            } />
            <Route path="/graph" element={<GraphPage />} />
            <Route path="/graph/ir" element={
              <ComingSoonPage
                title="Compiler IR"
                description="Intermediate representation graph after compiler transformations."
                icon="🔧"
              />
            } />
            <Route path="/graph/search" element={
              <ComingSoonPage
                title="Graph Search"
                description="Advanced pattern search across the graph."
                icon="🔍"
              />
            } />
            <Route path="/tensor" element={<TensorPage />} />
            <Route path="/quantization" element={
              <ComingSoonPage
                title="Quantization"
                description="Per-layer quantization parameters and calibration data."
                icon="⚡"
              />
            } />
            <Route path="/partition" element={
              <ComingSoonPage
                title="Partition"
                description="NPU core partition and op assignment."
                icon="⬡"
              />
            } />
            <Route path="/memory" element={
              <ComingSoonPage
                title="Memory"
                description="Memory allocation map and buffer addresses."
                icon="💾"
              />
            } />
            <Route path="/scheduling" element={
              <ComingSoonPage
                title="Scheduling"
                description="Operation execution schedule and dependencies."
                icon="🕐"
              />
            } />
            <Route path="/profiling" element={
              <ComingSoonPage
                title="Profiling"
                description="Per-operation execution time and performance metrics."
                icon="📊"
              />
            } />
            <Route path="/code" element={
              <ComingSoonPage
                title="Generated Code"
                description="Compiler-generated C/assembly code for each operation."
                icon="💻"
              />
            } />
            <Route path="/settings" element={
              <ComingSoonPage
                title="Settings"
                description="Viewer preferences and backend configuration."
                icon="⚙️"
              />
            } />
            <Route path="*" element={<Navigate to="/project" replace />} />
          </Routes>
        </main>

        <DetailPanel />
      </div>
    </BrowserRouter>
  );
}
