import { Cpu, FolderGit2, ChevronRight } from 'lucide-react';
import { useProjectStore } from '../stores/projectStore';
import { useNavigate } from 'react-router-dom';

export default function Header() {
  const project = useProjectStore((s) => s.project);
  const navigate = useNavigate();

  return (
    <header className="app-header">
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
    </header>
  );
}
