import React from 'react';
import {
  Activity,
  Bot,
  LayoutDashboard,
  Map,
  Package,
  Settings,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/reliefgrid';

interface SidebarProps {
  activeView: NavSection;
  onNavigate: (view: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingRecommendationsCount: number;
  unassignedOrDelayedCount: number;
  lowStockCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  pendingRecommendationsCount,
  unassignedOrDelayedCount,
  lowStockCount,
}) => {
  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    warn?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'map', label: 'Live Map', icon: <Map size={17} /> },
    {
      id: 'supplies',
      label: 'Supplies',
      icon: <Package size={17} />,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
      warn: lowStockCount > 0,
    },
    {
      id: 'deliveries',
      label: 'Deliveries',
      icon: <Truck size={17} />,
      badge: unassignedOrDelayedCount > 0 ? unassignedOrDelayedCount : undefined,
      warn: unassignedOrDelayedCount > 0,
    },
    {
      id: 'agents',
      label: 'AI Agents',
      icon: <Bot size={17} />,
      badge: pendingRecommendationsCount > 0 ? pendingRecommendationsCount : undefined,
      warn: pendingRecommendationsCount > 0,
    },
    { id: 'activity', label: 'Activity Log', icon: <Activity size={17} /> },
  ];

  const handleSelect = (view: NavSection) => {
    onNavigate(view);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-overlay"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`sidebar ${mobileOpen ? 'open' : ''}`}
        aria-label="Primary Navigation"
      >
        <div className="sidebar-brand">
          <div className="brand-mark">
            <div className="brand-icon" aria-hidden="true">
              <ShieldAlert size={18} />
            </div>
            <div>
              <div className="brand-name">ReliefGrid</div>
              <span className="brand-sub">Emergency Logistics Ops</span>
            </div>
          </div>
          {mobileOpen && (
            <button
              type="button"
              className="icon-btn"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              style={{ background: '#1e293b', color: '#fff', borderColor: '#334155' }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Command Center</div>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activeView === item.id ? 'active' : ''}`}
              onClick={() => handleSelect(item.id)}
              aria-current={activeView === item.id ? 'page' : undefined}
            >
              <span className="nav-item-left">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className={`nav-count tabular ${item.warn ? 'warn' : ''}`}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}

          <div className="nav-section-label" style={{ marginTop: 12 }}>
            Administration
          </div>
          <button
            type="button"
            className={`nav-item ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => handleSelect('settings')}
            aria-current={activeView === 'settings' ? 'page' : undefined}
          >
            <span className="nav-item-left">
              <Settings size={17} />
              <span>Settings &amp; Feeds</span>
            </span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="demo-sidebar-note">
            <strong>DEMO MODE ACTIVE</strong>
            <br />
            Synthetic feeds &amp; local rule agents only. External dispatch &amp; ERP APIs disconnected.
          </div>
        </div>
      </aside>
    </>
  );
};
