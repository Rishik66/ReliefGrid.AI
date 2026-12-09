import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Truck,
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
import { KpiGrid } from '../components/KpiGrid';
import { SchematicMap } from '../components/SchematicMap';
import { EmptyPanel, StatusBadge } from '../components/StatusBadge';
import { toneForSeverity } from '../components/statusTones';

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
  recommendations: _recommendations,
  activityLog,
  onNavigate,
  onInspectAlert,
  onDecideRecommendation: _onDecideRecommendation,
}) => {
  const metrics = useMemo(() => {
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
    const closedRoadsCount = roads.filter((r) => r.status === 'Closed').length;
    const openTasks = [...delayedDeliveries, ...needsHelp];

    return {
      totalNetAvailable,
      totalReserved,
      atRiskCount: atRiskItems.length,
      activeDeliveriesCount: activeDeliveries.length,
      delayedDeliveriesCount: delayedDeliveries.length,
      needsHelpCount: needsHelp.length,
      availableVehiclesCount: availableVehicles.length,
      inTransitVehiclesCount: inTransitVehicles.length,
      closedRoadsCount,
      openTasks,
    };
  }, [inventory, suppliers, deliveries, vehicles, roads]);

  const { openTasks } = metrics;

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
      <KpiGrid
        totalNetAvailable={metrics.totalNetAvailable}
        totalReserved={metrics.totalReserved}
        atRiskCount={metrics.atRiskCount}
        activeDeliveriesCount={metrics.activeDeliveriesCount}
        delayedDeliveriesCount={metrics.delayedDeliveriesCount}
        needsHelpCount={metrics.needsHelpCount}
        availableVehiclesCount={metrics.availableVehiclesCount}
        inTransitVehiclesCount={metrics.inTransitVehiclesCount}
        totalVehiclesCount={vehicles.length}
        closedRoadsCount={metrics.closedRoadsCount}
        hazardsCount={hazards.length}
        alertsCount={alerts.length}
      />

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

          {/* Waiting & Delayed Deliveries (operational snapshot) */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Truck size={16} />
                  Deliveries Waiting for Action
                </h2>
                <div className="card-subtitle">
                  Delayed or waiting deliveries you can handle in Deliveries or ask AI Assistant
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onNavigate('deliveries')}
              >
                Open Deliveries <ArrowRight size={13} />
              </button>
            </div>
            <div className="card-body">
              {openTasks.length === 0 ? (
                <EmptyPanel
                  title="All deliveries on track"
                  description="No delayed or unassigned deliveries right now."
                />
              ) : (
                <div className="stack-list">
                  {openTasks.slice(0, 3).map((del) => (
                    <div
                      key={del.id}
                      className={`list-item-card ${del.status === 'Delayed' ? 'danger' : 'warn'}`}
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
                        <strong style={{ fontSize: 13.5 }}>{del.destinationName}</strong>
                        <StatusBadge
                          label={del.status}
                          tone={del.status === 'Delayed' ? 'danger' : 'warn'}
                        />
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {del.title} ({del.totalWeightKg} kg)
                      </div>
                      <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onNavigate('deliveries', del.id)}
                        >
                          Open Delivery <ArrowRight size={13} />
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
                <div className="card-subtitle">Latest updates from your team and ReliefGrid AI</div>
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
                        <strong style={{ fontSize: 12.5 }}>
                          {entry.actorType === 'agent' ? 'ReliefGrid AI' : entry.actor}
                        </strong>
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
