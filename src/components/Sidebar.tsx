import React from 'react';
import {
  Activity,
  Bot,
  Download,
  Home,
  Map,
  Package,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { SAFETY_GUIDES, type DisasterId } from '../data/safetyGuides';
import type { NavSection } from '../types/reliefgrid';

interface SidebarProps {
  activeView: NavSection;
  onNavigate: (view: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingRecommendationsCount: number;
  unassignedOrDelayedCount: number;
  lowStockCount: number;
  offlineMapsCount: number;
  selectedDisaster: DisasterId;
  onSelectDisaster: (id: DisasterId) => void;
  onSelectDisasterAndOpenGuide: (id: DisasterId) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  pendingRecommendationsCount,
  unassignedOrDelayedCount,
  lowStockCount,
  offlineMapsCount,
  selectedDisaster,
  onSelectDisaster,
  onSelectDisasterAndOpenGuide,
}) => {
  const activeGuide =
    SAFETY_GUIDES.find((g) => g.id === selectedDisaster) ?? SAFETY_GUIDES[0];
  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    warn?: boolean;
  }[] = [
    { id: 'overview', label: 'Home', icon: <Home size={17} /> },
    { id: 'map', label: 'Area Map', icon: <Map size={17} /> },
    {
      id: 'offline-maps',
      label: 'Offline Maps',
      icon: <Download size={17} />,
      badge: offlineMapsCount > 0 ? offlineMapsCount : undefined,
    },
    { id: 'safety-guide', label: 'Safety Guide', icon: <ShieldCheck size={17} /> },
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
      label: 'AI Assistant',
      icon: <Bot size={17} />,
      badge: pendingRecommendationsCount > 0 ? pendingRecommendationsCount : undefined,
      warn: pendingRecommendationsCount > 0,
    },
    { id: 'activity', label: 'History', icon: <Activity size={17} /> },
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
        aria-label="Main Menu"
      >
        <div className="sidebar-brand">
          <div className="brand-mark">
            <div className="brand-icon" aria-hidden="true">
              <ShieldAlert size={18} />
            </div>
            <div>
              <div className="brand-name">ReliefGrid</div>
              <span className="brand-sub">Disaster Supply Helper</span>
            </div>
          </div>
          {mobileOpen && (
            <button
              type="button"
              className="icon-btn"
              onClick={onCloseMobile}
              aria-label="Close menu"
              style={{ background: '#1e293b', color: '#fff', borderColor: '#334155' }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Menu</div>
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
            Account
          </div>
          <button
            type="button"
            className={`nav-item ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => handleSelect('settings')}
            aria-current={activeView === 'settings' ? 'page' : undefined}
          >
            <span className="nav-item-left">
              <Settings size={17} />
              <span>Settings</span>
            </span>
          </button>

          {/* Interactive Disaster Safety Instructions directly inside the Sidebar */}
          <div className="nav-section-label" style={{ marginTop: 12 }}>
            Safety Instructions
          </div>
          <div className="sidebar-safety-card" aria-label="Area Disaster Safety Instructions">
            <label
              htmlFor="sidebar-disaster-select"
              style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#f8fafc' }}
            >
              Select Disaster in Your Area
            </label>
            <select
              id="sidebar-disaster-select"
              className="select select-sm"
              style={{
                width: '100%',
                background: '#0f172a',
                color: '#f8fafc',
                borderColor: '#334155',
              }}
              value={selectedDisaster}
              onChange={(e) => {
                onSelectDisaster(e.target.value as DisasterId);
              }}
            >
              {SAFETY_GUIDES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <ol className="sidebar-safety-steps">
              {activeGuide.doNow.map((step, idx) => (
                <li key={`${activeGuide.id}-sb-${idx}`}>{step}</li>
              ))}
            </ol>

            {activeGuide.doNotDo[0] && (
              <div className="sidebar-safety-warn">
                <strong>Avoid:</strong> {activeGuide.doNotDo[0]}
              </div>
            )}

            <button
              type="button"
              className="btn btn-sm"
              style={{
                width: '100%',
                justifyContent: 'center',
                background: '#1e293b',
                color: '#f8fafc',
                borderColor: '#334155',
              }}
              onClick={() => {
                onSelectDisasterAndOpenGuide(selectedDisaster);
                onCloseMobile();
              }}
            >
              Open Full Safety Checklist →
            </button>
          </div>
        </nav>
      </aside>
    </>
  );
};
