import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  FolderOpen, GitBranch, Layers, Zap, Divide, MemoryStick,
  Clock, BarChart2, Code2, Settings, ChevronRight, PanelLeftClose
} from 'lucide-react';
import { useLayoutStore } from '../stores/layoutStore';

interface MenuItem {
  label: string;
  icon: React.ReactNode;
  path?: string;
  children?: SubMenuItem[];
  disabled?: boolean;
}

interface SubMenuItem {
  label: string;
  path: string;
  disabled?: boolean;
}

const MENU: MenuItem[] = [
  {
    label: 'Project',
    icon: <FolderOpen size={15} />,
    children: [
      { label: 'Open Workspace', path: '/project' },
      { label: 'Project Summary', path: '/project/summary' },
      { label: 'Access Logs', path: '/logs' },
    ],
  },
  {
    label: 'Graph',
    icon: <GitBranch size={15} />,
    children: [
      { label: 'Source Graph', path: '/graph' },
      { label: 'Compiler IR', path: '/graph/ir' },
      { label: 'Graph Search', path: '/graph/search' },
    ],
  },
  {
    label: 'Tensor',
    icon: <Layers size={15} />,
    children: [
      { label: 'Tensor List', path: '/tensor' },
      { label: 'Tensor Detail', path: '/tensor/detail' },
    ],
  },
  { label: 'Quantization', icon: <Zap size={15} />, path: '/quantization' },
  { label: 'Partition', icon: <Divide size={15} />, path: '/partition' },
  { label: 'Memory', icon: <MemoryStick size={15} />, path: '/memory' },
  { label: 'Scheduling', icon: <Clock size={15} />, path: '/scheduling' },
  { label: 'Profiling', icon: <BarChart2 size={15} />, path: '/profiling' },
  { label: 'Generated Code', icon: <Code2 size={15} />, path: '/code' },
  { label: 'Settings', icon: <Settings size={15} />, path: '/settings' },
];

export default function MainMenu() {
  const location = useLocation();
  const isLeftMenuOpen = useLayoutStore((s) => s.isLeftMenuOpen);
  const toggleLeftMenu = useLayoutStore((s) => s.toggleLeftMenu);

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const isGroupActive = (item: MenuItem) => {
    if (item.path) return isActive(item.path);
    if (item.children) return item.children.some((c) => c.path && isActive(c.path));
    return false;
  };

  return (
    <nav className={`app-sidebar${!isLeftMenuOpen ? ' app-sidebar--collapsed' : ''}`} aria-label="Main navigation">
      <div className="sidebar-header">
        <span className="sidebar-header__title">NAVIGATION</span>
        <button
          className="sidebar-toggle-btn"
          onClick={toggleLeftMenu}
          title="메뉴 접기 (Collapse)"
          aria-label="Collapse Left Menu"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {MENU.map((item) => (
        <div key={item.label} className="menu-section">
          {item.children ? (
            <>
              <div
                className={`menu-item ${item.disabled ? 'menu-item--disabled' : ''} ${
                  isGroupActive(item) ? 'menu-item--active' : ''
                }`}
                style={{ fontWeight: 600, fontSize: '12px' }}
              >
                <span className="menu-item__icon">{item.icon}</span>
                {item.label}
                {item.disabled && (
                  <span className="menu-item__badge">SOON</span>
                )}
              </div>
              <div className="menu-submenu">
                {item.children.map((child) =>
                  child.disabled ? (
                    <div
                      key={child.label}
                      className="menu-item menu-item--disabled"
                    >
                      <ChevronRight size={12} className="menu-item__icon" />
                      {child.label}
                    </div>
                  ) : (
                    <NavLink
                      key={child.label}
                      to={child.path}
                      className={({ isActive }) =>
                        `menu-item${isActive ? ' menu-item--active' : ''}`
                      }
                    >
                      <ChevronRight size={12} className="menu-item__icon" />
                      {child.label}
                    </NavLink>
                  )
                )}
              </div>
            </>
          ) : item.disabled ? (
            <div className="menu-item menu-item--disabled">
              <span className="menu-item__icon">{item.icon}</span>
              {item.label}
              <span className="menu-item__badge">SOON</span>
            </div>
          ) : (
            <NavLink
              to={item.path!}
              className={({ isActive }) =>
                `menu-item${isActive ? ' menu-item--active' : ''}`
              }
            >
              <span className="menu-item__icon">{item.icon}</span>
              {item.label}
            </NavLink>
          )}
        </div>
      ))}
    </nav>
  );
}
