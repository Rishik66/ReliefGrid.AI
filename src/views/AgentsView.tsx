import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Edit3,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AgentRecommendation,
  DeliveryMission,
  DeliveryStatus,
  HazardZone,
  Incident,
  InventoryItem,
  MapLocationNode,
  NavSection,
  OrderStatus,
  PriorityLevel,
  ReliefOrder,
  RoadSegment,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';
import type { DisasterId } from '../data/safetyGuides';
import {
  askReliefGridAssistant,
  checkServerAiStatus,
  runBuiltInAssistant,
  type AssistantActionProposal,
} from '../services/aiAssistant';
import {
  formatRecommendationHandoffTrace,
  getSwarmStatusSnapshot,
} from '../services/swarmCoordinator';
import { validatePromptInput } from '../services/validators';
import { EmptyPanel, StatusBadge } from '../components/StatusBadge';

interface AgentsViewProps {
  incident: Incident;
  hazards: HazardZone[];
  roads: RoadSegment[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  orders: ReliefOrder[];
  vehicles: Vehicle[];
  deliveries: DeliveryMission[];
  locations: MapLocationNode[];
  recommendations: AgentRecommendation[];
  focusedRecordId: string | null;
  onClearFocus: () => void;
  onTriggerScenario: () => void;
  onDecideRecommendation: (
    id: string,
    decision: 'accept' | 'reject',
    overrides?: { vehicleId?: string; supplierId?: string; reason?: string },
  ) => boolean;
  onAssignVehicle: (deliveryId: string, vehicleId: string) => { ok: boolean; error?: string };
  onRerouteDelivery: (deliveryId: string) => void;
  onUpdateDeliveryStatus: (deliveryId: string, status: DeliveryStatus) => void;
  onCreateOrder: (params: {
    supplierId: string;
    destinationId: string;
    lines: { inventoryItemId: string; quantity: number }[];
    initialStatus: Extract<OrderStatus, 'Draft' | 'Awaiting Approval' | 'Reserved'>;
    notes: string;
  }) => { ok: boolean; error?: string };
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onCreateRequest: (params: {
    title: string;
    destinationId: string;
    priority: PriorityLevel;
    inventoryItemId: string;
    quantity: number;
  }) => { ok: boolean; error?: string };
  onOpenSafetyGuide: (disasterId: DisasterId) => void;
  onNavigate: (view: NavSection, recordId?: string) => void;
  offlineMode?: boolean;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sourceLabel?: string;
  actions?: AssistantActionProposal[];
}

const QUICK_PROMPTS = [
  'Handle everything urgent right now',
  'Find a safe route for delayed deliveries',
  'Match a free truck to a waiting delivery',
  'Check low supplies & order restock',
  'Earthquake safety steps & guide',
  'Open offline city map downloader',
];

function renderFormattedMessage(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return part.replace(/\*\*/g, '');
  });
}

export const AgentsView: React.FC<AgentsViewProps> = ({
  incident,
  hazards,
  roads,
  suppliers,
  inventory,
  orders,
  vehicles,
  deliveries,
  locations,
  recommendations,
  focusedRecordId,
  onClearFocus: _onClearFocus,
  onTriggerScenario,
  onDecideRecommendation,
  onAssignVehicle,
  onRerouteDelivery,
  onUpdateDeliveryStatus,
  onCreateOrder,
  onUpdateOrderStatus,
  onCreateRequest,
  onOpenSafetyGuide,
  onNavigate,
  offlineMode = false,
}) => {
  const [aiServerInfo, setAiServerInfo] = useState<{
    configured: boolean;
    provider: string;
  }>({ configured: false, provider: 'local' });

  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [chat, setChat] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi! I am ReliefGrid AI — your single assistant for everything: road & flood checks, warehouse orders, truck matching, safe detours, disaster safety guides, and offline maps.`,
    },
  ]);

  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [editVehicleId, setEditVehicleId] = useState<string>('');
  const [editSupplierId, setEditSupplierId] = useState<string>('');
  const [decisionNote, setDecisionNote] = useState<string>('');
  const nextTurnIdRef = useRef(1);

  const swarmAgents = useMemo(
    () =>
      getSwarmStatusSnapshot({
        roads,
        hazards,
        suppliers,
        inventory,
        vehicles,
        deliveries,
      }),
    [roads, hazards, suppliers, inventory, vehicles, deliveries],
  );

  useEffect(() => {
    void checkServerAiStatus().then(setAiServerInfo);
  }, []);

  const highlightedRecId = useMemo(
    () =>
      focusedRecordId && recommendations.some((r) => r.id === focusedRecordId)
        ? focusedRecordId
        : null,
    [focusedRecordId, recommendations],
  );

  const sendQuestion = async (questionText: string) => {
    const validated = validatePromptInput(questionText);
    if (!validated.ok || thinking) return;
    const q = validated.value;

    const uId = `u-${nextTurnIdRef.current++}`;
    const userTurn: ChatTurn = {
      id: uId,
      role: 'user',
      text: q,
    };
    setChat((prev) => [...prev, userTurn]);
    setInput('');
    setThinking(true);

    try {
      const reply = await askReliefGridAssistant(
        q,
        {
          incident,
          hazards,
          roads,
          suppliers,
          inventory,
          orders,
          vehicles,
          deliveries,
          locations,
        },
        { forceOffline: offlineMode, timeoutMs: 8000 },
      );

      const aId = `a-${nextTurnIdRef.current++}`;
      const assistantTurn: ChatTurn = {
        id: aId,
        role: 'assistant',
        text: reply.reply,
        sourceLabel:
          reply.source === 'cloud'
            ? `Cloud AI (${reply.provider})`
            : 'Answered via Local Offline Engine',
        actions: reply.proposedActions,
      };
      setChat((prev) => [...prev, assistantTurn]);
    } catch {
      const fallback = runBuiltInAssistant(q, {
        incident,
        hazards,
        roads,
        suppliers,
        inventory,
        orders,
        vehicles,
        deliveries,
        locations,
      });
      const aId = `a-${nextTurnIdRef.current++}`;
      setChat((prev) => [
        ...prev,
        {
          id: aId,
          role: 'assistant',
          text: fallback.reply,
          sourceLabel: 'Answered via Local Offline Engine',
          actions: fallback.proposedActions,
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  const executeAction = (action: AssistantActionProposal) => {
    if (action.type === 'assign-dispatch' && action.deliveryId && action.vehicleId) {
      onAssignVehicle(action.deliveryId, action.vehicleId);
    } else if (action.type === 'reroute-delivery' && action.deliveryId) {
      onRerouteDelivery(action.deliveryId);
    } else if (
      action.type === 'update-delivery-status' &&
      action.deliveryId &&
      action.newDeliveryStatus
    ) {
      onUpdateDeliveryStatus(action.deliveryId, action.newDeliveryStatus);
    } else if (
      action.type === 'create-order' &&
      action.supplierId &&
      action.destinationId &&
      action.inventoryItemId
    ) {
      onCreateOrder({
        supplierId: action.supplierId,
        destinationId: action.destinationId,
        lines: [{ inventoryItemId: action.inventoryItemId, quantity: action.quantity ?? 20 }],
        initialStatus: 'Reserved',
        notes: `Prepared by ReliefGrid AI: ${action.title}`,
      });
    } else if (action.type === 'update-order-status' && action.orderId && action.newOrderStatus) {
      onUpdateOrderStatus(action.orderId, action.newOrderStatus);
    } else if (
      action.type === 'create-request' &&
      action.destinationId &&
      action.inventoryItemId
    ) {
      onCreateRequest({
        title: action.title,
        destinationId: action.destinationId,
        priority: action.priority ?? 'High',
        inventoryItemId: action.inventoryItemId,
        quantity: action.quantity ?? 20,
      });
    } else if (action.type === 'scan-all') {
      onTriggerScenario();
    } else if (action.type === 'open-safety-guide' && action.disasterId) {
      onOpenSafetyGuide(action.disasterId);
    } else if (action.type === 'navigate-view' && action.targetView) {
      onNavigate(action.targetView, action.deliveryId ?? action.orderId ?? action.supplierId);
    }
  };

  const handleChatAction = (
    turnId: string,
    action: AssistantActionProposal,
    decision: 'approved' | 'skipped',
  ) => {
    if (decision === 'approved') {
      executeAction(action);
    }

    setChat((prev) =>
      prev.map((turn) =>
        turn.id !== turnId
          ? turn
          : {
              ...turn,
              actions: turn.actions?.map((a) =>
                a.id === action.id ? { ...a, status: decision } : a,
              ),
            },
      ),
    );
  };

  const handleApproveAllTurn = (turnId: string, actions: AssistantActionProposal[]) => {
    const pendingList = actions.filter((a) => !a.status || a.status === 'pending');
    for (const act of pendingList) {
      executeAction(act);
    }
    setChat((prev) =>
      prev.map((turn) =>
        turn.id !== turnId
          ? turn
          : {
              ...turn,
              actions: turn.actions?.map((a) =>
                !a.status || a.status === 'pending' ? { ...a, status: 'approved' } : a,
              ),
            },
      ),
    );
  };

  const startEditing = (rec: AgentRecommendation) => {
    setEditingRecId(rec.id);
    setEditVehicleId(rec.proposedAction.vehicleId ?? '');
    setEditSupplierId(rec.proposedAction.supplierId ?? '');
    setDecisionNote('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Single Unified AI Assistant Chat */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Bot size={17} />
              ReliefGrid AI Assistant
            </h2>
            <div className="card-subtitle">
              One assistant for everything: road checks, supplies, trucks, routes, and requests
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <StatusBadge
              label={
                offlineMode
                  ? 'Local Offline Engine Active'
                  : aiServerInfo.configured
                    ? `Cloud AI Ready (${aiServerInfo.provider})`
                    : 'Local Offline Engine Active'
              }
              tone={offlineMode ? 'warn' : aiServerInfo.configured ? 'safe' : 'info'}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={onTriggerScenario}
            >
              <RefreshCw size={13} /> Scan All Updates
            </button>
          </div>
        </div>

        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Compact Autonomous Swarm Status Header */}
          <div
            className="banner banner-info"
            style={{ alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px' }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 700 }}>
              Autonomous Swarm Online · 3 Agents: SENTINEL · ATLAS · ORION
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {swarmAgents.map((agent) => (
                <span
                  key={agent.role}
                  className={`badge ${agent.status === 'Alert' ? 'warn' : 'safe'}`}
                  title={`${agent.title}: ${agent.latestNote}`}
                  style={{ fontSize: 11 }}
                >
                  {agent.role}: {agent.latestNote}
                </span>
              ))}
            </div>
          </div>

          {/* Quick One-Tap Questions */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="btn btn-sm"
                disabled={thinking}
                onClick={() => void sendQuestion(prompt)}
              >
                <Sparkles size={12} /> {prompt}
              </button>
            ))}
          </div>

          {/* Conversation History */}
          <div
            className="stack-list"
            aria-live="polite"
            aria-label="AI Assistant conversation"
            style={{
              maxHeight: 460,
              overflowY: 'auto',
              padding: 10,
              background: 'var(--bg-surface-subtle)',
              borderRadius: 6,
              border: '1px solid var(--border-subtle)',
            }}
          >
            {chat.map((turn) => (
              <div
                key={turn.id}
                className="list-item-card"
                style={{
                  background: turn.role === 'user' ? 'var(--info-bg)' : '#ffffff',
                  borderColor: turn.role === 'user' ? 'var(--info-border)' : 'var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ fontSize: 12.5 }}>
                    {turn.role === 'user' ? 'You' : 'ReliefGrid AI Assistant'}
                  </strong>
                  {turn.sourceLabel && (
                    <span
                      className={`badge ${
                        turn.sourceLabel.includes('Local Offline') ? 'warn' : 'safe'
                      }`}
                      style={{ fontSize: 11, padding: '1px 7px' }}
                    >
                      {turn.sourceLabel}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>
                  {renderFormattedMessage(turn.text)}
                </div>

                {turn.actions && turn.actions.length > 0 && (
                  <div className="stack-list" style={{ marginTop: 6 }}>
                    {turn.actions.filter((a) => !a.status || a.status === 'pending').length >= 2 && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-safe btn-sm"
                          onClick={() => handleApproveAllTurn(turn.id, turn.actions!)}
                        >
                          <Check size={13} /> Approve All (
                          {turn.actions.filter((a) => !a.status || a.status === 'pending').length})
                        </button>
                      </div>
                    )}
                    {turn.actions.map((act) => (
                      <div key={act.id} className="list-item-card warn">
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{act.title}</div>
                        {act.handoffTrace && (
                          <div style={{ marginTop: 2 }}>
                            <span className="badge info" style={{ fontSize: 11 }}>
                              {act.handoffTrace}
                            </span>
                          </div>
                        )}
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          {act.summary}
                        </div>
                        {act.status === 'pending' || !act.status ? (
                          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                            <button
                              type="button"
                              className="btn btn-safe btn-sm"
                              onClick={() => handleChatAction(turn.id, act, 'approved')}
                            >
                              <Check size={13} /> Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => handleChatAction(turn.id, act, 'skipped')}
                            >
                              <X size={13} /> Skip
                            </button>
                          </div>
                        ) : (
                          <StatusBadge
                            label={act.status === 'approved' ? 'Approved' : 'Skipped'}
                            tone={act.status === 'approved' ? 'safe' : 'neutral'}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {thinking && (
              <div className="list-item-card" style={{ color: 'var(--text-muted)' }}>
                Checking supplies, roads, and trucks...
              </div>
            )}
          </div>

          {/* Ask Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input
              type="text"
              className="input"
              style={{ flex: 1 }}
              placeholder="Ask the AI Assistant anything (e.g. Which truck can deliver to Cedar Point?)..."
              aria-label="Ask the ReliefGrid AI Assistant"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={thinking || !input.trim()}
            >
              <Send size={14} /> Ask
            </button>
          </form>
        </div>
      </div>

      {/* Pending Action Queue */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Suggested Actions ({recommendations.length})</h2>
            <div className="card-subtitle">
              Nothing is ordered or sent until you click Approve
            </div>
          </div>
        </div>
        <div className="card-body">
          {recommendations.length === 0 ? (
            <EmptyPanel
              title="No pending actions"
              description="Ask the AI Assistant above or click 'Scan All Updates' to check for new suggestions."
            />
          ) : (
            <div className="stack-list">
              {recommendations.map((rec) => {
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
                      <strong style={{ fontSize: 14 }}>{rec.title}</strong>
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
                    <div>
                      <span className="badge info" style={{ fontSize: 11 }}>
                        {formatRecommendationHandoffTrace(rec)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      <strong>Why:</strong> {rec.explanation}
                    </div>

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
