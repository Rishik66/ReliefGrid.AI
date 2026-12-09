import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Edit3,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AgentEvent,
  AgentProfile,
  AgentRecommendation,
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
  suppliers,
  vehicles,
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
      <div className="banner banner-info">
        <div>
          <strong>Smart Helpers:</strong> These helpers watch roads, supplies, and trucks to suggest safe deliveries. Nothing is ordered or sent until <strong>you click Approve</strong>.
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onTriggerScenario}
        >
          <RefreshCw size={13} /> Check for New Suggestions
        </button>
      </div>

      {/* Simple 6 Helper Cards */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Bot size={16} />
              Your 6 Helpers
            </h2>
            <div className="card-subtitle">
              Each helper watches one part of your relief work
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onNavigate('settings')}
          >
            Helper Settings
          </button>
        </div>
        <div className="card-body">
          <div className="grid-3">
            {agents.map((agent) => (
              <div key={agent.id} className="list-item-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{agent.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {agent.shortRole}
                    </div>
                  </div>
                  <StatusBadge
                    label={agent.status === 'Awaiting Review' ? 'Waiting' : 'Ready'}
                    tone={agent.status === 'Awaiting Review' ? 'info' : 'safe'}
                  />
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  {agent.latestFinding}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Suggestions Waiting for You */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <ShieldCheck size={16} />
              Suggestions ({recommendations.length})
            </h2>
            <div className="card-subtitle">
              Approve a suggestion, change the truck/warehouse, or skip it
            </div>
          </div>
        </div>
        <div className="card-body">
          {recommendations.length === 0 ? (
            <EmptyPanel
              title="No suggestions right now"
              description="Click 'Check for New Suggestions' above to see if any deliveries need help."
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
                    className={`list-item-card ${isPending ? 'warn' : ''}`}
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
                        <span className="badge info">{agent?.name ?? 'Helper'}</span>
                        <strong style={{ fontSize: 14 }}>{rec.title}</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <StatusBadge
                          label={
                            rec.status === 'Pending Review'
                              ? 'Needs Approval'
                              : rec.status === 'Rejected'
                                ? 'Skipped'
                                : 'Approved'
                          }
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

                    <div style={{ fontSize: 13 }}>{rec.summary}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      <strong>Why:</strong> {rec.explanation}
                    </div>

                    <div
                      style={{
                        background: 'var(--bg-surface-subtle)',
                        padding: '8px 10px',
                        borderRadius: 4,
                        fontSize: 12.5,
                      }}
                    >
                      <strong>Checked:</strong> {rec.evidence.join(' · ')}
                    </div>

                    {rec.decisionReason && (
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        <strong>Note:</strong> {rec.decisionReason}
                      </div>
                    )}

                    {isPending && isEditing && (
                      <div
                        className="list-item-card"
                        style={{ background: 'var(--bg-surface-subtle)', marginTop: 4 }}
                      >
                        <strong style={{ fontSize: 12.5 }}>Change Truck or Warehouse</strong>
                        <div className="grid-2">
                          {rec.proposedAction.type === 'assign-dispatch' && (
                            <>
                              <label className="form-label">
                                Warehouse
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
                                Truck / Van
                                <select
                                  className="select select-sm"
                                  value={editVehicleId}
                                  onChange={(e) => setEditVehicleId(e.target.value)}
                                >
                                  {vehicles
                                    .filter((v) => v.status !== 'Maintenance')
                                    .map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {v.callsign} ({v.status}, max {v.maxCapacityKg} kg)
                                      </option>
                                    ))}
                                </select>
                              </label>
                            </>
                          )}
                        </div>
                        <label className="form-label">
                          Note (optional)
                          <input
                            type="text"
                            className="input input-sm"
                            placeholder="Add a quick note..."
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
                          <Check size={13} /> Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => startEditing(rec)}
                        >
                          <Edit3 size={13} /> Change
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() =>
                            onDecideRecommendation(rec.id, 'reject', {
                              reason: 'Skipped by team member.',
                            })
                          }
                        >
                          <X size={13} /> Skip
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
                            Open Delivery <ArrowRight size={12} />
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
    </div>
  );
};
