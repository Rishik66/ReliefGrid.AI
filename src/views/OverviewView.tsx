import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  Package,
  Truck,
  X,
} from 'lucide-react';
import type {
  ActivityLogEntry,
  AgentRecommendation,
  DataFeed,
  DeliveryMission,
  HazardZone,
  Incident,
  InventoryItem,
  MapLocationNode,
  NavSection,
  OperationalAlert,
  ReliefOrder,
  RoadSegment,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';
import { getNetAvailableQty, getStockStatus, isFeedStale } from '../engine/coordinationEngine';
import { SchematicMap } from '../components/SchematicMap';
import { EmptyPanel, StatusBadge, toneForSeverity } from '../components/StatusBadge';

interface OverviewViewProps {
  incident: Incident;
  lastSyncLabel: string;
  feeds: DataFeed[];
  hazards: HazardZone[];
  roads: RoadSegment[];
  locations: MapLocationNode[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  orders: ReliefOrder[];
  vehicles: Vehicle[];
  deliveries: DeliveryMission[];
  alerts: OperationalAlert[];
  recommendations: AgentRecommendation[];
  activityLog: ActivityLogEntry[];
  onNavigate: (view: NavSection, recordId?: string) => void;
  onInspectAlert: (alert: OperationalAlert) => void;
  onDecideRecommendation: (id: string, decision: 'accept' | 'reject') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  incident,
  lastSyncLabel,
  feeds,
  hazards,
  roads,
  locations,
  suppliers,
  inventory,
  orders,
  vehicles,
  deliveries,
  alerts,
  recommendations,
  activityLog,
  onNavigate,
  onInspectAlert,
  onDecideRecommendation,
}) => {
  const totalNetAvailable = inventory.reduce((s, i) => s + getNetAvailableQty(i), 0);
  const totalReserved = inventory.reduce((s, i) => s + i.reservedQty, 0);
  const atRiskItems = inventory.filter((i) => {
    const sup = suppliers.find((s) => s.id === i.supplierId);
    const st = getStockStatus(i, sup);
    return st === 'Low Stock' || st === 'Unavailable';
  });

  const activeDeliveries = deliveries.filter(
    (d) => d.status === 'In Transit' || d.status === 'Ready' || d.status === 'Planned',
  );
  const delayedDeliveries = deliveries.filter((d) => d.status === 'Delayed');
  const urgentUnassigned = deliveries.filter(
    (d) =>
      (d.status === 'Unassigned' || d.status === 'Awaiting Approval') &&
      (d.priority === 'Critical' || d.priority === 'High'),
  );

  const availableVehicles = vehicles.filter((v) => v.status === 'Available');
  const inTransitVehicles = vehicles.filter((v) => v.status === 'In Transit');

  const pendingRecs = recommendations.filter((r) => r.status === 'Pending Review');
  const staleFeeds = feeds.filter(isFeedStale);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Stale data warning banner if any feed is stale */}
      {staleFeeds.length > 0 && (
        <div className="banner banner-warn" role="status">
          <div>
            <strong>Stale Demo Feed Warning:</strong>{' '}
            {staleFeeds
              .map((f) => `${f.name} (${f.lastUpdatedMinutesAgo}m old, status: ${f.status})`)
              .join(' · ')}
            . Related AI confidence scores have been automatically reduced.
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onNavigate('settings')}
          >
            Inspect Feeds
          </button>
        </div>
      )}

      {/* Incident Operational Summary */}
      <div className="card">
        <div className="card-body" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-primary)' }}>Situation Summary:</strong>{' '}
            {incident.summary}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Supplies Available / Reserved</span>
            <Package size={15} color="var(--safe-fg)" />
          </div>
          <div className="kpi-value tabular">
            {totalNetAvailable.toLocaleString()}{' '}
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
              net units
            </span>
          </div>
          <div className="kpi-detail tabular">
            {totalReserved.toLocaleString()} reserved ·{' '}
            <span style={{ color: atRiskItems.length > 0 ? 'var(--warn-fg)' : 'var(--ok-fg)', fontWeight: 600 }}>
              {atRiskItems.length} item{atRiskItems.length === 1 ? '' : 's'} low/unavailable
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Deliveries &amp; Urgent Queue</span>
            <Truck size={15} color="var(--info-fg)" />
          </div>
          <div className="kpi-value tabular">
            {activeDeliveries.length}{' '}
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
              active
            </span>
          </div>
          <div className="kpi-detail tabular">
            <span style={{ color: delayedDeliveries.length > 0 ? 'var(--danger-fg)' : 'inherit', fontWeight: 600 }}>
              {delayedDeliveries.length} delayed
            </span>{' '}
            · {urgentUnassigned.length} urgent unassigned/pending
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Fleet Readiness</span>
            <Truck size={15} color="var(--ok-fg)" />
          </div>
          <div className="kpi-value tabular">
            {availableVehicles.length}{' '}
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
              available
            </span>
          </div>
          <div className="kpi-detail tabular">
            {inTransitVehicles.length} in transit · {vehicles.length} total demo units
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>AI Proposals Pending Review</span>
            <Bot size={15} color="var(--warn-fg)" />
          </div>
          <div className="kpi-value tabular">{pendingRecs.length}</div>
          <div className="kpi-detail">
            Approval-gated · {hazards.length} hazard zones · {roads.filter((r) => r.status === 'Closed').length} road closures
          </div>
        </div>
      </div>

      {/* Main Asymmetric Command Grid */}
      <div className="overview-grid">
        {/* Left Column: Map + AI Operations Panel */}
        <div className="overview-col">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Incident Operational Map</h2>
                <div className="card-subtitle">
                  Simulated schematic view of flood zones, closures, depots, vehicles &amp; routes
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('map')}
              >
                Full Map Controls <ArrowRight size={13} />
              </button>
            </div>
            <div className="card-body" style={{ padding: 12 }}>
              <SchematicMap
                incidentName={incident.name}
                lastSyncLabel={lastSyncLabel}
                hazards={hazards}
                roads={roads}
                locations={locations}
                suppliers={suppliers}
                inventory={inventory}
                vehicles={vehicles}
                deliveries={deliveries}
                orders={orders}
                height={380}
                onNavigateToView={(v, id) => onNavigate(v, id)}
              />
            </div>
          </div>

          {/* Compact AI Operations Panel */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Bot size={16} />
                  AI Operations Proposals (Simulated Demo Rules)
                </h2>
                <div className="card-subtitle">
                  Evidence-backed proposals; reserving stock or dispatching vehicles requires human approval
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('agents')}
              >
                All 6 Agents <ArrowRight size={13} />
              </button>
            </div>
            <div className="card-body">
              {pendingRecs.length === 0 ? (
                <EmptyPanel
                  title="No pending AI proposals"
                  description="All current recommendations have been reviewed. Use 'Simulate Update Cycle' in the header to test a new scenario."
                />
              ) : (
                <div className="stack-list">
                  {pendingRecs.slice(0, 3).map((rec) => (
                    <div key={rec.id} className="list-item-card warn">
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
                          <span className="badge info">{rec.id}</span>
                          <strong style={{ fontSize: 13.5 }}>{rec.title}</strong>
                        </div>
                        <span
                          className={`badge tabular ${rec.confidencePct < 70 ? 'warn' : 'safe'}`}
                        >
                          {rec.confidencePct}% est. confidence
                        </span>
                      </div>

                      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {rec.summary}
                      </div>

                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--text-muted)',
                          background: 'var(--bg-surface-subtle)',
                          padding: '6px 9px',
                          borderRadius: 4,
                        }}
                      >
                        <strong>Evidence:</strong> {rec.evidence.join(' · ')}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                        <button
                          type="button"
                          className="btn btn-safe btn-sm"
                          onClick={() => onDecideRecommendation(rec.id, 'accept')}
                        >
                          <Check size={13} /> Approve &amp; Execute
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => onDecideRecommendation(rec.id, 'reject')}
                        >
                          <X size={13} /> Reject
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onNavigate('agents', rec.id)}
                        >
                          Inspect / Edit
                        </button>
                        <span className="tabular" style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {rec.timestampLabel}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Prioritized Alerts + Activity Feed */}
        <div className="overview-col">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <AlertTriangle size={16} color="var(--warn-fg)" />
                  Prioritized Alerts
                </h2>
                <div className="card-subtitle">Click an alert to jump to its record</div>
              </div>
              <span className="badge neutral tabular">{alerts.length} active</span>
            </div>
            <div className="card-body">
              {alerts.length === 0 ? (
                <EmptyPanel
                  title="No active alerts"
                  description="No simulated alerts for this incident."
                />
              ) : (
                <div className="stack-list">
                  {alerts.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      className={`list-item-card clickable ${
                        alert.severity === 'critical' ? 'urgent' : 'warn'
                      }`}
                      style={{ textAlign: 'left', width: '100%' }}
                      onClick={() => onInspectAlert(alert)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <StatusBadge
                          label={alert.severity.toUpperCase()}
                          tone={toneForSeverity(alert.severity)}
                        />
                        <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {alert.timestampLabel}
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{alert.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Source: {alert.source}
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}>
                        Next: {alert.nextAction} →
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Activity size={16} />
                  Recent Activity Feed
                </h2>
                <div className="card-subtitle">Agent findings &amp; operator actions</div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('activity')}
              >
                Full Log <ArrowRight size={13} />
              </button>
            </div>
            <div className="card-body">
              <div className="stack-list">
                {activityLog.slice(0, 6).map((entry) => (
                  <div key={entry.id} className="list-item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong style={{ fontSize: 12.5 }}>{entry.actor}</strong>
                      <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {entry.timestampLabel}
                      </span>
                    </div>
                    <div style={{ fontSize: 13 }}>{entry.action}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>
                        {entry.affectedRecord}
                      </span>
                      <StatusBadge
                        label={entry.outcome}
                        tone={
                          entry.outcome === 'Accepted' || entry.outcome === 'Completed'
                            ? 'safe'
                            : entry.outcome === 'Rejected'
                              ? 'danger'
                              : 'warn'
                        }
                        withIcon={false}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
