import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Header from './layout/Header';
import MainMenu from './layout/MainMenu';
import DetailPanel from './layout/DetailPanel';
import ProjectPage from './pages/ProjectPage';
import GraphPage from './pages/GraphPage';
import TensorPage from './pages/TensorPage';
import ComingSoonPage from './pages/ComingSoonPage';
import AccessLogPage from './pages/AccessLogPage';

export default function App() {
  return (
    <BrowserRouter>
      <div className="app-shell">
        <Header />
        <MainMenu />

        <main className="app-content" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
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
