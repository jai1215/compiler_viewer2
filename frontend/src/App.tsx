import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react';
import Header from './layout/Header';
import MainMenu from './layout/MainMenu';
import DetailPanel from './layout/DetailPanel';
import ProjectPage from './pages/ProjectPage';
import ProjectSummaryPage from './pages/ProjectPage/ProjectSummaryPage';
import ProjectViewerPage from './pages/ProjectPage/ProjectViewerPage';
import AccessLogPage from './pages/AccessLogPage';
import GraphPage from './pages/GraphPage';
import CompilerIRPage from './pages/GraphPage/CompilerIRPage';
import GraphSearchPage from './pages/GraphPage/GraphSearchPage';
import TensorPage from './pages/TensorPage';
import TensorDetailPage from './pages/TensorPage/TensorDetailPage';
import QuantizationPage from './pages/QuantizationPage';
import PartitionPage from './pages/PartitionPage';
import MemoryPage from './pages/MemoryPage';
import SchedulingPage from './pages/SchedulingPage';
import ProfilingPage from './pages/ProfilingPage';
import CodePage from './pages/CodePage';
import CompilerAnalysisPage from './pages/CompilerAnalysisPage';
import SettingsPage from './pages/SettingsPage';
import { TensorComparatorPage } from './features/tensor-comparator';
import { useLayoutStore } from './stores/layoutStore';
import UrlPathLoader from './components/UrlPathLoader';


export default function App() {
  return <BrowserRouter><AppShell /></BrowserRouter>;
}

function AppShell() {
  const hasOwnDetail = useLocation().pathname === '/project/analysis';
  const isLeftMenuOpen = useLayoutStore((s) => s.isLeftMenuOpen);
  const isRightPanelOpen = useLayoutStore((s) => s.isRightPanelOpen);
  const toggleLeftMenu = useLayoutStore((s) => s.toggleLeftMenu);
  const toggleRightPanel = useLayoutStore((s) => s.toggleRightPanel);

  const leftWidth = isLeftMenuOpen ? 'var(--sidebar-width)' : '0px';
  const rightWidth = isRightPanelOpen && !hasOwnDetail ? 'var(--detail-width)' : '0px';

  return (
    <>
      <UrlPathLoader />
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

          {!isRightPanelOpen && !hasOwnDetail && (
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
            <Route path="/project/viewer" element={<ProjectViewerPage />} />
            <Route path="/project/summary" element={<ProjectSummaryPage />} />
            <Route path="/logs" element={<AccessLogPage />} />
            
            <Route path="/graph" element={<GraphPage />} />
            <Route path="/graph/ir" element={<CompilerIRPage />} />
            <Route path="/graph/search" element={<GraphSearchPage />} />
            
            <Route path="/tensor" element={<TensorPage />} />
            <Route path="/tensor/detail" element={<TensorDetailPage />} />
            
            <Route path="/quantization" element={<QuantizationPage />} />
            <Route path="/partition" element={<PartitionPage />} />
            <Route path="/memory" element={<MemoryPage />} />
            <Route path="/scheduling" element={<SchedulingPage />} />
            <Route path="/profiling" element={<ProfilingPage />} />
            <Route path="/code" element={<CodePage />} />
            <Route path="/project/analysis" element={<CompilerAnalysisPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/util/comparator" element={<TensorComparatorPage />} />
            <Route path="/tensor-comparator" element={<Navigate to="/util/comparator" replace />} />
            
            <Route path="*" element={<Navigate to="/project" replace />} />
          </Routes>
        </main>

        {!hasOwnDetail && <DetailPanel />}
      </div>
    </>
  );
}
