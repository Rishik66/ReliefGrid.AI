import React, { useState } from 'react';
import { Bell, Menu, User, Wifi, WifiOff } from 'lucide-react';
import type {
  Incident,
  NavSection,
  OperatorProfile,
  OperationalAlert,
} from '../types/reliefgrid';
import type { SupabaseSyncStatus } from '../services/supabaseClient';
import { StatusBadge } from './StatusBadge';
import { toneForSeverity } from './statusTones';

interface TopBarProps {
  incident: Incident;
  operator: OperatorProfile;
  alerts: OperationalAlert[];
  supabaseStatus: SupabaseSyncStatus;
  offlineMode: boolean;
  queuedSyncCount: number;
  onToggleOfflineMode: () => void;
  onOpenMobileMenu: () => void;
  onChangeRole: (role: OperatorProfile['role']) => void;
  onInspectAlert: (alert: OperationalAlert) => void;
  onOpenSettings: (view: NavSection) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  incident,
  operator,
  alerts,
  supabaseStatus,
  offlineMode,
  queuedSyncCount,
  onToggleOfflineMode,
  onOpenMobileMenu,
  onChangeRole,
  onInspectAlert,
  onOpenSettings,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadAlerts = alerts.filter((a) => !a.acknowledged);
  const effectiveOffline =
    offlineMode || (typeof navigator !== 'undefined' && navigator.onLine === false);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
        >
          <Menu size={18} />
        </button>

        <span className="badge info topbar-incident-pill">
          {incident.name}
        </span>

        {effectiveOffline ? (
          <span className="badge warn" title="All data saved in browser IndexedDB/localStorage">
            <WifiOff size={12} /> Offline Mode — Local Cache &amp; Rule Engine Active
            {queuedSyncCount > 0 ? ` (${queuedSyncCount} queued)` : ''}
          </span>
        ) : (
          supabaseStatus.userEmail && (
            <span className="badge safe hide-xs">
              Saved Online ({supabaseStatus.userEmail})
            </span>
          )
        )}
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className={`btn btn-sm ${offlineMode ? 'btn-primary' : ''}`}
          role="switch"
          aria-checked={offlineMode}
          onClick={onToggleOfflineMode}
          title="Test full offline resilience without opening DevTools"
        >
          {offlineMode ? <Wifi size={14} /> : <WifiOff size={14} />}
          <span>{offlineMode ? 'Go Back Online' : 'Offline Mode Test'}</span>
        </button>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Alerts (${unreadAlerts.length})`}
            aria-expanded={notifOpen}
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
          >
            <Bell size={15} />
            <span className="hide-xs">Alerts</span>
            {unreadAlerts.length > 0 && (
              <span className="badge-dot tabular">{unreadAlerts.length}</span>
            )}
          </button>

          {notifOpen && (
            <div className="popover-panel" role="region" aria-label="Alerts">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <strong style={{ fontSize: 13 }}>Alerts ({alerts.length})</strong>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setNotifOpen(false)}
                >
                  Close
                </button>
              </div>
              <div className="stack-list" style={{ maxHeight: 300, overflowY: 'auto' }}>
                {alerts.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Everything looks good right now.
                  </div>
                ) : (
                  alerts.map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      className={`list-item-card clickable ${al.severity === 'critical' ? 'urgent' : 'warn'}`}
                      style={{ textAlign: 'left', width: '100%' }}
                      onClick={() => {
                        onInspectAlert(al);
                        setNotifOpen(false);
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <StatusBadge
                          label={al.severity === 'critical' ? 'Urgent' : 'Important'}
                          tone={toneForSeverity(al.severity)}
                          withIcon={false}
                        />
                        <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {al.timestampLabel}
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{al.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--accent)' }}>{al.nextAction} →</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Your profile"
            aria-expanded={profileOpen}
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
          >
            <User size={15} />
            <span className="hide-xs">{operator.name}</span>
          </button>

          {profileOpen && (
            <div className="popover-panel" role="region" aria-label="Profile Menu">
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{operator.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {operator.role}
                </div>
              </div>
              <label className="form-label" style={{ marginBottom: 10 }}>
                Your Role
                <select
                  className="select select-sm"
                  value={operator.role}
                  onChange={(e) =>
                    onChangeRole(e.target.value as OperatorProfile['role'])
                  }
                >
                  <option value="Emergency Coordinator">Team Coordinator</option>
                  <option value="Logistics Dispatcher">Delivery Dispatcher</option>
                  <option value="Field Operations Lead">Field Lead</option>
                </select>
              </label>
              <button
                type="button"
                className="btn btn-sm"
                style={{ width: '100%' }}
                onClick={() => {
                  onOpenSettings('settings');
                  setProfileOpen(false);
                }}
              >
                Account &amp; Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
