import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  Edit3,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AgentEvent,
  AgentProfile,
  AgentRecommendation,
  AutonomyPolicy,
  NavSection,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';
import { EmptyPanel, StatusBadge } from '../components/StatusBadge';

interface AgentsViewProps {
  agents: AgentProfile[];
  recommendations: AgentRecommendation[];
  agentEvents: AgentEvent[];
  suppliers: Supplier[];
  vehicles: Vehicle[];
  autonomyPolicy: AutonomyPolicy;
  focusedRecordId: string | null;
  onClearFocus: () => void;
  onTriggerScenario: () => void;
  onDecideRecommendation: (
    id: string,
    decision: 'accept' | 'reject',
    overrides?: { vehicleId?: string; supplierId?: string; reason?: string },
  ) => boolean;
  onNavigate: (view: NavSection, recordId?: string) => void;
}

export const AgentsView: React.FC<AgentsViewProps> = ({
  agents,
  recommendations,
  agentEvents,
  suppliers,
  vehicles,
  autonomyPolicy,
  focusedRecordId,
  onClearFocus,
  onTriggerScenario,
  onDecideRecommendation,
  onNavigate,
}) => {
  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [editVehicleId, setEditVehicleId] = useState<string>('');
  const [editSupplierId, setEditSupplierId] = useState<string>('');
  const [decisionNote, setDecisionNote] = useState<string>('');
  const [highlightedRecId, setHighlightedRecId] = useState<string | null>(null);

  useEffect(() => {
    if (!focusedRecordId) return;
    const found = recommendations.find((r) => r.id === focusedRecordId);
    if (found) {
      setHighlightedRecId(found.id);
      onClearFocus();
    }
  }, [focusedRecordId, recommendations, onClearFocus]);

  const startEditing = (rec: AgentRecommendation) => {
    setEditingRecId(rec.id);
    setEditVehicleId(rec.proposedAction.vehicleId ?? '');
    setEditSupplierId(rec.proposedAction.supplierId ?? '');
    setDecisionNote('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Honest Demo Agent Disclosure */}
      <div className="banner banner-info">
        <div>
          <strong>Simulated Demo Agent Runtime:</strong> These 6 specialist agents run deterministic local coordination rules in your browser. External AI inference is disconnected. Safe assessments run automatically; reserving supplier stock or dispatching vehicles remains <strong>human-approval gated</strong>.
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onTriggerScenario}
        >
          <Play size={13} /> Run Simulated Update Cycle
        </button>
      </div>

      {/* 6 Specialist Agent Cards */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Bot size={16} />
              Specialist Coordination Agents (6)
            </h2>
            <div className="card-subtitle">
              Current operational status, monitored feeds, and latest deterministic findings
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onNavigate('settings')}
          >
            Autonomy Policy ({autonomyPolicy.autoPrioritizeRequests ? 'Guided Demo' : 'Manual'})
          </button>
        </div>
        <div className="card-body">
          <div className="grid-3">
            {agents.map((agent) => {
              const tone =
                agent.status === 'Flagged'
                  ? 'warn'
                  : agent.status === 'Awaiting Review'
                    ? 'info'
                    : agent.status === 'Active'
                      ? 'safe'
                      : 'neutral';

              return (
                <div key={agent.id} className="list-item-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{agent.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {agent.shortRole}
                      </div>
                    </div>
                    <StatusBadge label={agent.status} tone={tone} />
                  </div>

                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    <strong>Latest finding:</strong> {agent.latestFinding}
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    <strong>Inputs:</strong> {agent.inputsMonitored.join(', ')}
                  </div>

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 6,
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 11.5,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>{agent.autonomyNote}</span>
                    <span className="tabular" style={{ whiteSpace: 'nowrap', marginLeft: 6 }}>
                      {agent.lastRunMinutesAgo}m ago
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recommendations Queue + Causal Event Timeline */}
      <div className="overview-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <ShieldCheck size={16} />
                Agent Recommendations &amp; Proposals ({recommendations.length})
              </h2>
              <div className="card-subtitle">
                Inspect evidence and confidence before accepting, editing, or rejecting
              </div>
            </div>
          </div>
          <div className="card-body">
            {recommendations.length === 0 ? (
              <EmptyPanel
                title="No recommendations generated"
                description="Click 'Run Simulated Update Cycle' above to generate a new coordination proposal."
              />
            ) : (
              <div className="stack-list">
                {recommendations.map((rec) => {
                  const agent = agents.find((a) => a.id === rec.agentId);
                  const isPending = rec.status === 'Pending Review';
                  const isEditing = editingRecId === rec.id;
                  const isHighlighted = highlightedRecId === rec.id;

                  return (
                    <div
                      key={rec.id}
                      className={`list-item-card ${
                        isPending ? 'warn' : ''
                      }`}
                      style={
                        isHighlighted
                          ? { boxShadow: '0 0 0 2px var(--focus-ring)' }
                          : undefined
                      }
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="mono badge neutral">{rec.id}</span>
                          <span className="badge info">{agent?.name ?? rec.agentId}</span>
                          <span className="badge neutral">SIMULATED DEMO PROPOSAL</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <StatusBadge
                            label={rec.status}
                            tone={
                              rec.status === 'Pending Review'
                                ? 'warn'
                                : rec.status === 'Rejected'
                                  ? 'danger'
                                  : 'safe'
                            }
                          />
                          <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {rec.timestampLabel}
                          </span>
                        </div>
                      </div>

                      <div style={{ fontWeight: 700, fontSize: 14 }}>{rec.title}</div>
                      <div style={{ fontSize: 13 }}>{rec.summary}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        <strong>Why:</strong> {rec.explanation}
                      </div>

                      {/* Confidence Bar & Disclaimer */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          flexWrap: 'wrap',
                          fontSize: 12.5,
                        }}
                      >
                        <span className="tabular" style={{ fontWeight: 700 }}>
                          Confidence: {rec.confidencePct}%
                        </span>
                        <span className="confidence-bar-track" aria-hidden="true">
                          <span
                            className="confidence-bar-fill"
                            style={{
                              width: `${rec.confidencePct}%`,
                              background:
                                rec.confidencePct < 70
                                  ? '#d97706'
                                  : '#0f766e',
                            }}
                          />
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>{rec.confidenceNote}</span>
                      </div>

                      {/* Evidence List */}
                      <div
                        style={{
                          background: 'var(--bg-surface-subtle)',
                          padding: '8px 10px',
                          borderRadius: 4,
                          fontSize: 12.5,
                        }}
                      >
                        <strong>Evidence &amp; Constraints Checked:</strong>
                        <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                          {rec.evidence.map((ev, idx) => (
                            <li key={idx}>{ev}</li>
                          ))}
                        </ul>
                        <div style={{ marginTop: 4, fontSize: 12, color: 'var(--text-muted)' }}>
                          Affected records: <span className="mono">{rec.affectedRecordIds.join(', ')}</span>
                        </div>
                      </div>

                      {rec.decisionReason && (
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          <strong>Operator Decision Note:</strong> {rec.decisionReason}
                        </div>
                      )}

                      {/* Edit & Override Controls */}
                      {isPending && isEditing && (
                        <div
                          className="list-item-card"
                          style={{ background: 'var(--bg-surface-subtle)', marginTop: 4 }}
                        >
                          <strong style={{ fontSize: 12.5 }}>Edit Assignment Before Approving</strong>
                          <div className="grid-2">
                            {rec.proposedAction.type === 'assign-dispatch' && (
                              <>
                                <label className="form-label">
                                  Supplier
                                  <select
                                    className="select select-sm"
                                    value={editSupplierId}
                                    onChange={(e) => setEditSupplierId(e.target.value)}
                                  >
                                    {suppliers
                                      .filter((s) => s.operatingStatus !== 'Closed')
                                      .map((s) => (
                                        <option key={s.id} value={s.id}>
                                          {s.name} ({s.operatingStatus})
                                        </option>
                                      ))}
                                  </select>
                                </label>
                                <label className="form-label">
                                  Vehicle
                                  <select
                                    className="select select-sm"
                                    value={editVehicleId}
                                    onChange={(e) => setEditVehicleId(e.target.value)}
                                  >
                                    {vehicles
                                      .filter((v) => v.status !== 'Maintenance')
                                      .map((v) => (
                                        <option key={v.id} value={v.id}>
                                          {v.callsign} ({v.status}, {v.maxCapacityKg} kg)
                                        </option>
                                      ))}
                                  </select>
                                </label>
                              </>
                            )}
                          </div>
                          <label className="form-label">
                            Decision Rationale (recorded in Activity Log)
                            <input
                              type="text"
                              className="input input-sm"
                              placeholder="Optional rationale for edit or rejection..."
                              value={decisionNote}
                              onChange={(e) => setDecisionNote(e.target.value)}
                            />
                          </label>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              className="btn btn-safe btn-sm"
                              onClick={() => {
                                const ok = onDecideRecommendation(rec.id, 'accept', {
                                  vehicleId: editVehicleId || undefined,
                                  supplierId: editSupplierId || undefined,
                                  reason: decisionNote || undefined,
                                });
                                if (ok) setEditingRecId(null);
                              }}
                            >
                              Save &amp; Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setEditingRecId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {isPending && !isEditing && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                          <button
                            type="button"
                            className="btn btn-safe btn-sm"
                            onClick={() => onDecideRecommendation(rec.id, 'accept')}
                          >
                            <Check size={13} /> Accept &amp; Execute
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => startEditing(rec)}
                          >
                            <Edit3 size={13} /> Edit Proposal
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() =>
                              onDecideRecommendation(rec.id, 'reject', {
                                reason: 'Operator rejected proposal from AI Agents queue.',
                              })
                            }
                          >
                            <X size={13} /> Reject
                          </button>
                          {rec.proposedAction.deliveryId && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ marginLeft: 'auto' }}
                              onClick={() =>
                                onNavigate('deliveries', rec.proposedAction.deliveryId)
                              }
                            >
                              View {rec.proposedAction.deliveryId} <ArrowRight size={12} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Causal Event Chain */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Agent Event Chain</h2>
              <div className="card-subtitle">
                How one agent&apos;s finding triggered downstream coordination
              </div>
            </div>
          </div>
          <div className="card-body">
            {agentEvents.length === 0 ? (
              <EmptyPanel
                title="No agent events recorded"
                description="Run a simulated update cycle to observe causal agent triggers."
              />
            ) : (
              <div className="stack-list">
                {agentEvents.map((evt) => {
                  const actor = agents.find((a) => a.id === evt.agentId);
                  const parent = agents.find((a) => a.id === evt.triggeredByAgentId);
                  return (
                    <div key={evt.id} className="list-item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontWeight: 700, fontSize: 12.5 }}>
                          Step {evt.stepNumber}: {actor?.name ?? evt.agentId}
                        </span>
                        <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {evt.timestampLabel}
                        </span>
                      </div>
                      {parent && (
                        <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
                          Triggered by → {parent.name}
                        </div>
                      )}
                      <div style={{ fontSize: 12.5 }}>{evt.summary}</div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Records: {evt.affectedIds.join(', ')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="banner banner-warn" style={{ marginTop: 14 }}>
              <span style={{ display: 'inline-flex', gap: 6 }}>
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Demo recommendations never guarantee field safety. Verify road closures and supplier counts before field movement.
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
