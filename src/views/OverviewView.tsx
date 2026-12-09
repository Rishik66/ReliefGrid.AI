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
import { getNetAvailableQty, getStockStatus } from '../engine/coordinationEngine';
import { SchematicMap } from '../components/SchematicMap';
import { EmptyPanel, StatusBadge, toneForSeverity } from '../components/StatusBadge';

interface OverviewViewProps {
  incident: Incident;
  lastSyncLabel: string;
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
  const needsHelp = deliveries.filter(
    (d) => d.status === 'Unassigned' || d.status === 'Awaiting Approval',
  );

  const availableVehicles = vehicles.filter((v) => v.status === 'Available');
  const inTransitVehicles = vehicles.filter((v) => v.status === 'In Transit');

  const pendingRecs = recommendations.filter((r) => r.status === 'Pending Review');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Plain-English Situation Summary */}
      <div className="card">
        <div className="card-body" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-primary)' }}>What is happening:</strong>{' '}
            {incident.summary}
          </div>
        </div>
      </div>

      {/* 4 Simple Summary Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Supplies Ready to Send</span>
            <Package size={15} color="var(--safe-fg)" />
          </div>
          <div className="kpi-value tabular">
            {totalNetAvailable.toLocaleString()}{' '}
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
              items
            </span>
          </div>
          <div className="kpi-detail tabular">
            {totalReserved.toLocaleString()} packed ·{' '}
            <span style={{ color: atRiskItems.length > 0 ? 'var(--warn-fg)' : 'var(--ok-fg)', fontWeight: 600 }}>
              {atRiskItems.length} running low
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Deliveries</span>
            <Truck size={15} color="var(--info-fg)" />
          </div>
          <div className="kpi-value tabular">
            {activeDeliveries.length}{' '}
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
              in progress
            </span>
          </div>
          <div className="kpi-detail tabular">
            <span style={{ color: delayedDeliveries.length > 0 ? 'var(--danger-fg)' : 'inherit', fontWeight: 600 }}>
              {delayedDeliveries.length} delayed
            </span>{' '}
            · {needsHelp.length} waiting for a driver
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Trucks &amp; Vans</span>
            <Truck size={15} color="var(--ok-fg)" />
          </div>
          <div className="kpi-value tabular">
            {availableVehicles.length}{' '}
            <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
              free
            </span>
          </div>
          <div className="kpi-detail tabular">
            {inTransitVehicles.length} on the road · {vehicles.length} total
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Waiting for Approval</span>
            <Bot size={15} color="var(--warn-fg)" />
          </div>
          <div className="kpi-value tabular">{pendingRecs.length}</div>
          <div className="kpi-detail">
            {roads.filter((r) => r.status === 'Closed').length} closed roads · {hazards.length} danger areas
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="overview-grid">
        <div className="overview-col">
          {/* Map */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Area Map</h2>
                <div className="card-subtitle">
                  See floods, closed roads, warehouses, and trucks. You can also save your city map offline.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('map')}
              >
                Open Area Map <ArrowRight size={13} />
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNavigate('offline-maps')}
              >
                Offline Maps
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

          {/* Simple Suggestions Panel */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Bot size={16} />
                  Suggestions for You
                </h2>
                <div className="card-subtitle">
                  Review and approve before any supplies are reserved or trucks are sent
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('agents')}
              >
                Open AI Assistant <ArrowRight size={13} />
              </button>
            </div>
            <div className="card-body">
              {pendingRecs.length === 0 ? (
                <EmptyPanel
                  title="Nothing waiting right now"
                  description="All suggestions have been handled. Click 'Check for Updates' at the top to check again."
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
                        <strong style={{ fontSize: 13.5 }}>{rec.title}</strong>
                        <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {rec.timestampLabel}
                        </span>
                      </div>

                      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {rec.summary}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                        <button
                          type="button"
                          className="btn btn-safe btn-sm"
                          onClick={() => onDecideRecommendation(rec.id, 'accept')}
                        >
                          <Check size={13} /> Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => onDecideRecommendation(rec.id, 'reject')}
                        >
                          <X size={13} /> Skip
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onNavigate('agents', rec.id)}
                        >
                          More Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Needs Attention + Recent Updates */}
        <div className="overview-col">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <AlertTriangle size={16} color="var(--warn-fg)" />
                  Needs Attention
                </h2>
                <div className="card-subtitle">Click an item to open it</div>
              </div>
              <span className="badge neutral tabular">{alerts.length}</span>
            </div>
            <div className="card-body">
              {alerts.length === 0 ? (
                <EmptyPanel
                  title="No alerts"
                  description="Nothing urgent needs your attention."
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
                          label={alert.severity === 'critical' ? 'Urgent' : 'Important'}
                          tone={toneForSeverity(alert.severity)}
                        />
                        <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {alert.timestampLabel}
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{alert.title}</div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}>
                        {alert.nextAction} →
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
                  Recent Updates
                </h2>
                <div className="card-subtitle">Latest team and helper actions</div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('activity')}
              >
                Full History <ArrowRight size={13} />
              </button>
            </div>
            <div className="card-body">
              {activityLog.length === 0 ? (
                <EmptyPanel
                  title="No history yet"
                  description="Actions you approve or add will show up here."
                />
              ) : (
                <div className="stack-list">
                  {activityLog.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="list-item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <strong style={{ fontSize: 12.5 }}>{entry.actor}</strong>
                        <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {entry.timestampLabel}
                        </span>
                      </div>
                      <div style={{ fontSize: 13 }}>{entry.action}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
