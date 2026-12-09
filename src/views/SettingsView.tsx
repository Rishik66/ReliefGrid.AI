import React, { useState } from 'react';
import { Bell, Cloud, Lock, Plug, RotateCcw, Shield, Sliders } from 'lucide-react';
import type {
  AutonomyPolicy,
  DataFeed,
  Incident,
  IntegrationEndpoint,
  NotificationPrefs,
} from '../types/reliefgrid';
import type { SupabaseSyncStatus } from '../services/supabaseClient';
import { isFeedStale } from '../engine/coordinationEngine';
import { StatusBadge, toneForFeedStatus } from '../components/StatusBadge';

interface SettingsViewProps {
  incident: Incident;
  feeds: DataFeed[];
  autonomyPolicy: AutonomyPolicy;
  notificationPrefs: NotificationPrefs;
  integrations: IntegrationEndpoint[];
  simulateErrorBanner: boolean;
  supabaseStatus: SupabaseSyncStatus;
  onUpdateAutonomy: (patch: Partial<AutonomyPolicy>) => void;
  onUpdateNotifications: (patch: Partial<NotificationPrefs>) => void;
  onToggleErrorBanner: (enabled: boolean) => void;
  onRefreshFeeds: () => void;
  onResetDemo: () => void;
  onSignInCloud: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onSignUpCloud: (
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; needsConfirmation?: boolean; error?: string }>;
  onSignOutCloud: () => Promise<void>;
  onSyncNowCloud: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  incident,
  feeds,
  autonomyPolicy,
  notificationPrefs,
  integrations,
  simulateErrorBanner,
  supabaseStatus,
  onUpdateAutonomy,
  onUpdateNotifications,
  onToggleErrorBanner,
  onRefreshFeeds,
  onResetDemo,
  onSignInCloud,
  onSignUpCloud,
  onSignOutCloud,
  onSyncNowCloud,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authBusy, setAuthBusy] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || !authPassword) return;
    setAuthBusy(true);
    if (authMode === 'signin') {
      await onSignInCloud(authEmail.trim(), authPassword);
    } else {
      await onSignUpCloud(authEmail.trim(), authPassword);
    }
    setAuthBusy(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Supabase Cloud Database & Operator Auth */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Cloud size={16} />
              Supabase Postgres &amp; Auth Persistence
            </h2>
            <div className="card-subtitle">
              Public demo catalog (`demo_incidents`) reads via publishable key; operator workspaces &amp; audit logs sync per user via Row-Level Security
            </div>
          </div>
          <StatusBadge
            label={
              !supabaseStatus.configured
                ? 'Not Configured'
                : supabaseStatus.connected
                  ? 'Connected (Postgres + RLS)'
                  : 'Connection Error'
            }
            tone={
              !supabaseStatus.configured
                ? 'neutral'
                : supabaseStatus.connected
                  ? 'safe'
                  : 'danger'
            }
          />
        </div>
        <div className="card-body">
          <div className="grid-2">
            <div className="list-item-card">
              <div>
                <strong>Project Endpoint:</strong>{' '}
                <span className="mono">
                  {supabaseStatus.projectUrl ?? 'Not set (VITE_SUPABASE_URL)'}
                </span>
              </div>
              <div>
                <strong>Seed Catalog (`public.demo_incidents`):</strong>{' '}
                {supabaseStatus.connected ? 'Verified live read' : 'Fallback local baseline'}
              </div>
              <div>
                <strong>Operator Session:</strong>{' '}
                {supabaseStatus.userEmail
                  ? `Signed in as ${supabaseStatus.userEmail}`
                  : 'Not signed in (changes stored in localStorage)'}
              </div>
              {supabaseStatus.lastCloudSync && (
                <div>
                  <strong>Last Cloud Sync:</strong> {supabaseStatus.lastCloudSync}
                </div>
              )}
              {supabaseStatus.error && (
                <div style={{ color: 'var(--danger-fg)', fontSize: 12.5 }}>
                  <strong>Note:</strong> {supabaseStatus.error}
                </div>
              )}
            </div>

            {supabaseStatus.configured && (
              <div className="list-item-card">
                {supabaseStatus.userEmail ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ fontSize: 13 }}>
                      Workspace changes and audit entries automatically sync to{' '}
                      <span className="mono">workspace_snapshots</span> and{' '}
                      <span className="mono">activity_log_entries</span> under your RLS policy.
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void onSyncNowCloud()}
                      >
                        Sync Workspace Now
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void onSignOutCloud()}
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleAuthSubmit}
                    style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>
                        {authMode === 'signin'
                          ? 'Sign In to Sync Workspace'
                          : 'Create Operator Account'}
                      </strong>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))
                        }
                      >
                        {authMode === 'signin' ? 'Need an account?' : 'Have an account?'}
                      </button>
                    </div>
                    <div className="grid-2">
                      <input
                        type="email"
                        required
                        className="input input-sm"
                        placeholder="operator@example.org"
                        aria-label="Supabase operator email"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        className="input input-sm"
                        placeholder="Password (min 6 chars)"
                        aria-label="Supabase operator password"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={authBusy}
                    >
                      {authBusy
                        ? 'Authenticating...'
                        : authMode === 'signin'
                          ? 'Sign In & Enable Cloud Sync'
                          : 'Create Account & Enable Sync'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Incident Configuration & Demo Persistence */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Sliders size={16} />
              Incident &amp; Demo Workspace Configuration
            </h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="list-item-card">
              <div><strong>Active Incident:</strong> {incident.name} ({incident.code})</div>
              <div><strong>Region:</strong> {incident.region}</div>
              <div><strong>Command Lead:</strong> {incident.commandLead}</div>
              <div><strong>Mode:</strong> Self-contained Demo Mode (persisted locally in browser storage)</div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={onRefreshFeeds}>
                Refresh Demo Feed Timestamps
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onToggleErrorBanner(!simulateErrorBanner)}
              >
                {simulateErrorBanner ? 'Hide Simulated Feed Error' : 'Preview Feed Error State'}
              </button>
            </div>

            <div
              style={{
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Restore synthetic inventory, deliveries, and logs to initial baseline.
              </div>
              {!confirmReset ? (
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={13} /> Reset to Demo Baseline
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={() => {
                      onResetDemo();
                      setConfirmReset(false);
                    }}
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Bell size={16} />
              Operator Notification Preferences
            </h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(
              [
                ['alertOnCriticalHazards', 'Notify on critical flood or road closure updates'],
                ['alertOnStaleFeeds', 'Warn immediately when any data feed exceeds freshness threshold'],
                ['alertOnDelayedDeliveries', 'Highlight delayed or route-blocked deliveries'],
                ['alertOnAgentApprovals', 'Surface badge counts for pending AI approval proposals'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="list-item-card"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                }}
              >
                <span style={{ fontSize: 13 }}>{label}</span>
                <input
                  type="checkbox"
                  checked={notificationPrefs[key]}
                  onChange={(e) => onUpdateNotifications({ [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Agent Autonomy Policy */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Shield size={16} />
              Agent Autonomy &amp; Approval Gates
            </h2>
            <div className="card-subtitle">
              Reversible demo assessments can run automatically; real-world resource commitments remain locked behind human approval
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="grid-2">
            <div className="stack-list">
              <strong style={{ fontSize: 13 }}>Safe / Reversible Coordination Steps (Configurable)</strong>
              <label className="list-item-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>Auto-refresh Hazard &amp; Route Assessments</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Allows Hazard Monitor &amp; Route Safety to flag detours automatically
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autonomyPolicy.autoRefreshHazardAssessments}
                  onChange={(e) =>
                    onUpdateAutonomy({ autoRefreshHazardAssessments: e.target.checked })
                  }
                />
              </label>

              <label className="list-item-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>Auto-prioritize Incoming Requests</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Allows Demand Triage Agent to score urgency from shelter population
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autonomyPolicy.autoPrioritizeRequests}
                  onChange={(e) =>
                    onUpdateAutonomy({ autoPrioritizeRequests: e.target.checked })
                  }
                />
              </label>

              <label className="list-item-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>Auto-propose Supplier &amp; Vehicle Matches</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Generates draft proposals only; does not reserve or dispatch
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autonomyPolicy.autoProposeRoutesAndMatches}
                  onChange={(e) =>
                    onUpdateAutonomy({ autoProposeRoutesAndMatches: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="stack-list">
              <strong style={{ fontSize: 13 }}>Approval-Gated Commitments (Locked in Demo Mode)</strong>
              {[
                {
                  title: 'Reserve Supplier Inventory',
                  desc: 'Requires explicit human operator approval and an authenticated Supplier ERP integration.',
                },
                {
                  title: 'Commit Field Vehicles & Drivers',
                  desc: 'Requires dispatcher approval before assigning a vehicle or issuing a route.',
                },
                {
                  title: 'Send External Supplier / Field Comms',
                  desc: 'Disabled in demo mode; no external SMS, email, or webhook calls are permitted.',
                },
              ].map((gate) => (
                <div
                  key={gate.title}
                  className="list-item-card"
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'var(--bg-surface-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{gate.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{gate.desc}</div>
                  </div>
                  <span className="badge warn">
                    <Lock size={11} /> Gated
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Feed Freshness & Integration Boundaries */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Plug size={16} />
              Data Feeds &amp; External Integration Status
            </h2>
            <div className="card-subtitle">
              All adapters are currently Demo or Disconnected. Configure real APIs via backend environment variables — never paste credentials into the frontend.
            </div>
          </div>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <strong style={{ fontSize: 13 }}>Active Incident Demo Feeds</strong>
            <div className="table-wrap" style={{ marginTop: 8 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Feed Name</th>
                    <th>Source &amp; Adapter</th>
                    <th>Mode</th>
                    <th>Status</th>
                    <th>Freshness</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {feeds.map((f) => {
                    const stale = isFeedStale(f);
                    return (
                      <tr key={f.id}>
                        <td style={{ fontWeight: 600 }}>{f.name}</td>
                        <td>
                          <div>{f.sourceLabel}</div>
                          <div className="mono" style={{ color: 'var(--text-muted)' }}>
                            {f.adapterName}
                          </div>
                        </td>
                        <td>
                          <StatusBadge label={f.mode} tone="warn" withIcon={false} />
                        </td>
                        <td>
                          <StatusBadge
                            label={f.status}
                            tone={toneForFeedStatus(f.status, stale)}
                          />
                        </td>
                        <td className="tabular">
                          {f.lastUpdatedMinutesAgo}m ago (max {f.staleThresholdMinutes}m)
                          {stale && (
                            <div style={{ color: 'var(--warn-fg)', fontWeight: 600 }}>STALE</div>
                          )}
                        </td>
                        <td style={{ fontSize: 12.5 }}>{f.note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <strong style={{ fontSize: 13 }}>Service Adapter Boundaries</strong>
            <div className="grid-2" style={{ marginTop: 8 }}>
              {integrations.map((intg) => (
                <div key={intg.id} className="list-item-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong>{intg.name}</strong>
                    <StatusBadge
                      label={
                        intg.connectionState === 'DEMO_SIMULATED'
                          ? 'DEMO ADAPTER'
                          : 'DISCONNECTED'
                      }
                      tone={intg.connectionState === 'DEMO_SIMULATED' ? 'warn' : 'neutral'}
                    />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {intg.description}
                  </div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Interface: {intg.adapterInterface} · Backend Env: {intg.envVarHint}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
