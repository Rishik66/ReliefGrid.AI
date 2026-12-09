import React, { useState } from 'react';
import { Bell, Cloud, RotateCcw, Shield, Trash2 } from 'lucide-react';
import type {
  AutonomyPolicy,
  Incident,
  NotificationPrefs,
} from '../types/reliefgrid';
import type { SupabaseSyncStatus } from '../services/supabaseClient';
import { validateEmailInput } from '../services/validators';
import { StatusBadge } from '../components/StatusBadge';

interface SettingsViewProps {
  incident: Incident;
  autonomyPolicy: AutonomyPolicy;
  notificationPrefs: NotificationPrefs;
  supabaseStatus: SupabaseSyncStatus;
  onUpdateAutonomy: (patch: Partial<AutonomyPolicy>) => void;
  onUpdateNotifications: (patch: Partial<NotificationPrefs>) => void;
  onResetDemo: () => void;
  onClearData: () => void;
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
  autonomyPolicy,
  notificationPrefs,
  supabaseStatus,
  onUpdateAutonomy,
  onUpdateNotifications,
  onResetDemo,
  onClearData,
  onSignInCloud,
  onSignUpCloud,
  onSignOutCloud,
  onSyncNowCloud,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authBusy, setAuthBusy] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailCheck = validateEmailInput(authEmail);
    if (!emailCheck.ok || authPassword.length < 6) return;
    setAuthBusy(true);
    if (authMode === 'signin') {
      await onSignInCloud(emailCheck.value, authPassword);
    } else {
      await onSignUpCloud(emailCheck.value, authPassword);
    }
    setAuthBusy(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Save Online (Optional Sign In) */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Cloud size={16} />
              Save Your Work Online (Optional)
            </h2>
            <div className="card-subtitle">
              Your changes automatically save on this device. Sign in if you want to access them from another device.
            </div>
          </div>
          <StatusBadge
            label={supabaseStatus.userEmail ? 'Saved Online' : 'Saved on This Device'}
            tone={supabaseStatus.userEmail ? 'safe' : 'info'}
          />
        </div>
        <div className="card-body">
          {supabaseStatus.userEmail ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                Signed in as <strong>{supabaseStatus.userEmail}</strong>
                {supabaseStatus.lastCloudSync && (
                  <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>
                    (Last saved {supabaseStatus.lastCloudSync})
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void onSyncNowCloud()}
                >
                  Save Now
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
              style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 520 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>
                  {authMode === 'signin' ? 'Sign In' : 'Create Free Account'}
                </strong>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
                >
                  {authMode === 'signin' ? 'Create Account Instead' : 'Already Have an Account?'}
                </button>
              </div>
              <div className="grid-2">
                <input
                  type="email"
                  required
                  className="input input-sm"
                  placeholder="Email address"
                  aria-label="Email address"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  className="input input-sm"
                  placeholder="Password (6+ characters)"
                  aria-label="Password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                />
              </div>
              <div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={authBusy}>
                  {authBusy
                    ? 'Please wait...'
                    : authMode === 'signin'
                      ? 'Sign In'
                      : 'Create Account'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Simple Helper & Alert Settings */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Shield size={16} />
              AI Assistant Rules
            </h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="list-item-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
              <span style={{ fontSize: 13 }}>Suggest safe routes automatically when roads close</span>
              <input
                type="checkbox"
                checked={autonomyPolicy.autoRefreshHazardAssessments}
                onChange={(e) =>
                  onUpdateAutonomy({ autoRefreshHazardAssessments: e.target.checked })
                }
              />
            </label>
            <label className="list-item-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
              <span style={{ fontSize: 13 }}>Put urgent delivery requests at the top automatically</span>
              <input
                type="checkbox"
                checked={autonomyPolicy.autoPrioritizeRequests}
                onChange={(e) =>
                  onUpdateAutonomy({ autoPrioritizeRequests: e.target.checked })
                }
              />
            </label>
            <div className="list-item-card" style={{ background: 'var(--bg-surface-subtle)', fontSize: 12.5 }}>
              <strong>Safety Rule:</strong> ReliefGrid AI always asks you before reserving warehouse stock or sending a truck.
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Bell size={16} />
              Alerts
            </h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(
              [
                ['alertOnCriticalHazards', 'Show alerts when roads or bridges close'],
                ['alertOnDelayedDeliveries', 'Show alerts when a delivery is delayed'],
                ['alertOnAgentApprovals', 'Show badge count on AI Assistant for waiting suggestions'],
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

      {/* Workspace Data Controls */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Workspace Data ({incident.name})</h2>
        </div>
        <div className="card-body" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-sm" onClick={onResetDemo}>
            <RotateCcw size={13} /> Restore Starter Data
          </button>

          {!confirmClear ? (
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={13} /> Start Blank (Clear Sample Data)
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>Clear all deliveries &amp; history?</span>
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                onClick={() => {
                  onClearData();
                  setConfirmClear(false);
                }}
              >
                Yes, Clear
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
