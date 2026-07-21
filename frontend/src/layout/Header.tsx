import { Cpu, FolderGit2, ChevronRight, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useProjectStore } from '../stores/projectStore';
import { useLayoutStore } from '../stores/layoutStore';
import { useNavigate } from 'react-router-dom';

export default function Header() {
  const project = useProjectStore((s) => s.project);
  const isLeftMenuOpen = useLayoutStore((s) => s.isLeftMenuOpen);
  const isRightPanelOpen = useLayoutStore((s) => s.isRightPanelOpen);
  const toggleLeftMenu = useLayoutStore((s) => s.toggleLeftMenu);
  const toggleRightPanel = useLayoutStore((s) => s.toggleRightPanel);
  const navigate = useNavigate();

  return (
    <header className="app-header">
      <button
        className="header-toggle-btn"
        onClick={toggleLeftMenu}
        title={isLeftMenuOpen ? '왼쪽 메뉴 접기' : '왼쪽 메뉴 펼치기'}
        aria-label="Toggle Left Menu"
      >
        {isLeftMenuOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
      </button>

      <div className="app-header__logo">
        <div className="app-header__logo-icon">
          <Cpu size={14} />
        </div>
        Compiler Viewer
      </div>

      <div className="app-header__sep" />

      <div className="app-header__project">
        <FolderGit2 size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
        {project ? (
          <>
            <span
              className="app-header__project-name"
              title={project.path}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/project')}
            >
              {project.name ?? project.path}
            </span>
            {project.graph_json_path && (
              <>
                <ChevronRight size={12} style={{ color: 'var(--text-muted)' }} />
                <span style={{ color: 'var(--text-secondary)', fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {project.graph_json_path}
                </span>
              </>
            )}
          </>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>No workspace open</span>
        )}
      </div>

      <div className="app-header__status">
        <div className="status-dot status-dot--ok" />
        <span>Ready</span>
      </div>

      <div className="app-header__sep" />

      <button
        className="header-toggle-btn"
        onClick={toggleRightPanel}
        title={isRightPanelOpen ? '오른쪽 Detail 패널 접기' : '오른쪽 Detail 패널 펼치기'}
        aria-label="Toggle Right Panel"
      >
        {isRightPanelOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
      </button>
    </header>
  );
}

