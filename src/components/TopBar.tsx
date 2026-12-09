import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Menu,
  RefreshCw,
  RotateCcw,
  User,
} from 'lucide-react';
import type {
  Incident,
  NavSection,
  OperatorProfile,
  OperationalAlert,
} from '../types/reliefgrid';
import type { SupabaseSyncStatus } from '../services/supabaseClient';
import { StatusBadge, toneForSeverity } from './StatusBadge';

interface TopBarProps {
  incident: Incident;
  lastSyncLabel: string;
  operator: OperatorProfile;
  alerts: OperationalAlert[];
  staleFeedCount: number;
  supabaseStatus: SupabaseSyncStatus;
  onOpenMobileMenu: () => void;
  onRefreshFeeds: () => void;
  onChangeRole: (role: OperatorProfile['role']) => void;
  onResetDemo: () => void;
  onInspectAlert: (alert: OperationalAlert) => void;
  onOpenSettings: (view: NavSection) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  incident,
  lastSyncLabel,
  operator,
  alerts,
  staleFeedCount,
  supabaseStatus,
  onOpenMobileMenu,
  onRefreshFeeds,
  onChangeRole,
  onResetDemo,
  onInspectAlert,
  onOpenSettings,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadAlerts = alerts.filter((a) => !a.acknowledged);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={18} />
        </button>

        <span className="demo-pill" title="All data shown in this workspace is simulated demo data">
          <AlertTriangle size={13} aria-hidden="true" />
          <span>DEMO DATA</span>
          <span className="hide-xs">· NOT LIVE</span>
        </span>

        <span className="badge info topbar-incident-pill" title={`Active incident code ${incident.code}`}>
          {incident.code}: {incident.name}
        </span>

        <span className="sync-meta tabular">
          Last sync: {lastSyncLabel}
          {staleFeedCount > 0 && (
            <span className="badge warn" style={{ marginLeft: 4 }}>
              {staleFeedCount} stale feed{staleFeedCount > 1 ? 's' : ''}
            </span>
          )}
          {supabaseStatus.connected && (
            <span
              className="badge safe"
              style={{ marginLeft: 4 }}
              title={
                supabaseStatus.userEmail
                  ? `Cloud sync active as ${supabaseStatus.userEmail}`
                  : 'Connected to Supabase demo catalog; sign in in Settings to sync workspace'
              }
            >
              {supabaseStatus.userEmail ? 'Supabase Synced' : 'Supabase DB'}
            </span>
          )}
        </span>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="icon-btn"
          onClick={onRefreshFeeds}
          title="Refresh simulated feed timestamps"
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span className="hide-xs">Sync Demo Feeds</span>
        </button>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Notifications (${unreadAlerts.length} unacknowledged)`}
            aria-expanded={notifOpen}
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
          >
            <Bell size={15} />
            {unreadAlerts.length > 0 && (
              <span className="badge-dot tabular">{unreadAlerts.length}</span>
            )}
          </button>

          {notifOpen && (
            <div className="popover-panel" role="region" aria-label="Operational Notifications">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <strong style={{ fontSize: 13 }}>Priority Alerts ({alerts.length})</strong>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setNotifOpen(false)}
                >
                  Close
                </button>
              </div>
              <div className="stack-list" style={{ maxHeight: 300, overflowY: 'auto' }}>
                {alerts.map((al) => (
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
                        label={al.severity.toUpperCase()}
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
                ))}
              </div>
            </div>
          )}
        </div>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Operator profile and demo controls"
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
            <div className="popover-panel" role="region" aria-label="Operator Profile Menu">
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{operator.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {operator.shiftLabel}
                </div>
              </div>
              <label className="form-label" style={{ marginBottom: 10 }}>
                Demo Operator Role
                <select
                  className="select select-sm"
                  value={operator.role}
                  onChange={(e) =>
                    onChangeRole(e.target.value as OperatorProfile['role'])
                  }
                >
                  <option value="Emergency Coordinator">Emergency Coordinator</option>
                  <option value="Logistics Dispatcher">Logistics Dispatcher</option>
                  <option value="Field Operations Lead">Field Operations Lead</option>
                </select>
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    onOpenSettings('settings');
                    setProfileOpen(false);
                  }}
                >
                  Autonomy &amp; Integration Settings
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger-outline"
                  onClick={() => {
                    onResetDemo();
                    setProfileOpen(false);
                  }}
                >
                  <RotateCcw size={13} />
                  Reset Demo Baseline
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
