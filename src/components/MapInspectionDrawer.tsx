/**
 * Slide-over inspection drawer for Area Map entities (hazards, roads,
 * hubs/drop-offs, warehouses, vehicles, and delivery routes).
 */
import React from 'react';
import type {
  DeliveryMission,
  HazardZone,
  InventoryItem,
  MapLocationNode,
  ReliefOrder,
  RoadSegment,
  Supplier,
  Vehicle,
} from '../types/emergency';
import { getNetAvailableQty } from '../engine/coordinationEngine';
import { DetailDrawer } from './DetailDrawer';
import { StatusBadge } from './StatusBadge';
import { toneForDeliveryStatus, toneForSeverity } from './statusTones';

export type SelectedMapEntity =
  | { kind: 'hazard'; data: HazardZone }
  | { kind: 'road'; data: RoadSegment }
  | { kind: 'location'; data: MapLocationNode }
  | { kind: 'supplier'; data: Supplier }
  | { kind: 'vehicle'; data: Vehicle }
  | { kind: 'delivery'; data: DeliveryMission };

interface MapInspectionDrawerProps {
  selected: SelectedMapEntity | null;
  onClose: () => void;
  deliveries: DeliveryMission[];
  inventory: InventoryItem[];
  orders: ReliefOrder[];
  onNavigateToView?: (view: 'supplies' | 'deliveries' | 'agents', recordId?: string) => void;
  onRerouteDelivery?: (deliveryId: string) => void;
}

export const MapInspectionDrawer: React.FC<MapInspectionDrawerProps> = ({
  selected,
  onClose,
  deliveries,
  inventory,
  orders,
  onNavigateToView,
  onRerouteDelivery,
}) => {
  const title = selected
    ? selected.kind === 'hazard'
      ? `${selected.data.id}: ${selected.data.name}`
      : selected.kind === 'road'
        ? selected.data.name
        : selected.kind === 'location'
          ? selected.data.name
          : selected.kind === 'supplier'
            ? selected.data.name
            : selected.kind === 'vehicle'
              ? `${selected.data.callsign} (${selected.data.id})`
              : `${selected.data.id}: ${selected.data.title}`
    : '';

  return (
    <DetailDrawer
      open={Boolean(selected)}
      onClose={onClose}
      title={title}
      subtitle={selected ? `${selected.kind.toUpperCase()} Details` : undefined}
    >
      {selected?.kind === 'hazard' && (
        <>
          <StatusBadge
            label={`${selected.data.severity.toUpperCase()} · ${selected.data.hazardType}`}
            tone={toneForSeverity(selected.data.severity)}
          />
          <p style={{ margin: 0 }}>{selected.data.advisory}</p>
          <div className="list-item-card">
            <div>
              <strong>Last Updated:</strong> {selected.data.updatedMinutesAgo}m ago
            </div>
            {selected.data.waterLevelDeltaM !== undefined && (
              <div>
                <strong>Water Level:</strong> +{selected.data.waterLevelDeltaM} m above normal
              </div>
            )}
          </div>
        </>
      )}

      {selected?.kind === 'road' && (
        <>
          <StatusBadge
            label={`Road Status: ${selected.data.status}`}
            tone={
              selected.data.status === 'Closed'
                ? 'danger'
                : selected.data.status === 'Caution'
                  ? 'warn'
                  : 'safe'
            }
          />
          <div className="list-item-card">
            <div>
              <strong>Segment ID:</strong> {selected.data.id}
            </div>
            <div>
              <strong>Updated:</strong> {selected.data.updatedMinutesAgo}m ago
            </div>
            {selected.data.closureReason && (
              <div>
                <strong>Advisory:</strong> {selected.data.closureReason}
              </div>
            )}
          </div>
          {selected.data.status !== 'Open' && onNavigateToView && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  onClose();
                  onNavigateToView('agents');
                }}
              >
                Ask AI for Safe Detour
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onClose();
                  onNavigateToView('deliveries');
                }}
              >
                View Deliveries
              </button>
            </div>
          )}
        </>
      )}

      {selected?.kind === 'location' && (
        <>
          <StatusBadge
            label={selected.data.kind === 'depot' ? 'Staging Depot' : 'Delivery Destination'}
            tone="info"
          />
          <div className="list-item-card">
            <div>
              <strong>Sector:</strong> {selected.data.sector}
            </div>
            {selected.data.populationServed && (
              <div>
                <strong>Population Served:</strong>{' '}
                {selected.data.populationServed.toLocaleString()}
              </div>
            )}
            <div>
              <strong>Operational Note:</strong> {selected.data.statusNote}
            </div>
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Related Deliveries</strong>
            <div className="stack-list" style={{ marginTop: 6 }}>
              {deliveries
                .filter((d) => d.destinationId === selected.data.id)
                .map((d) => (
                  <div key={d.id} className="list-item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{d.id}</strong>
                      <StatusBadge label={d.status} tone={toneForDeliveryStatus(d.status)} />
                    </div>
                    <div style={{ fontSize: 12.5 }}>{d.title}</div>
                    {onNavigateToView && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          onClose();
                          onNavigateToView('deliveries', d.id);
                        }}
                      >
                        Open Delivery
                      </button>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </>
      )}

      {selected?.kind === 'supplier' && (
        <>
          <StatusBadge
            label={`Operating: ${selected.data.operatingStatus}`}
            tone={
              selected.data.operatingStatus === 'Closed'
                ? 'danger'
                : selected.data.operatingStatus === 'Limited'
                  ? 'warn'
                  : 'safe'
            }
          />
          <div className="list-item-card">
            <div>
              <strong>Location:</strong> {selected.data.locationName}
            </div>
            <div>
              <strong>Last Confirmation:</strong> {selected.data.lastConfirmationMinutesAgo}m ago
            </div>
            <div>
              <strong>Note:</strong> {selected.data.contactNote}
            </div>
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Available Inventory</strong>
            <div className="stack-list" style={{ marginTop: 6 }}>
              {inventory
                .filter((i) => i.supplierId === selected.data.id)
                .map((item) => (
                  <div key={item.id} className="list-item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{item.name}</strong>
                      <span className="tabular">
                        {getNetAvailableQty(item)} {item.unit} net
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Total: {item.availableQty} · Reserved: {item.reservedQty}
                    </div>
                  </div>
                ))}
            </div>
          </div>
          {onNavigateToView && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                const id = selected.data.id;
                onClose();
                onNavigateToView('supplies', id);
              }}
            >
              Open in Supplies &amp; Create Order
            </button>
          )}
        </>
      )}

      {selected?.kind === 'vehicle' &&
        (() => {
          const veh = selected.data;
          const assignedDel = deliveries.find((d) => d.id === veh.assignedDeliveryId);
          return (
            <>
              <StatusBadge
                label={veh.status}
                tone={
                  veh.status === 'Available'
                    ? 'safe'
                    : veh.status === 'Maintenance'
                      ? 'danger'
                      : 'info'
                }
              />
              <div className="list-item-card">
                <div>
                  <strong>Type:</strong> {veh.vehicleType}
                </div>
                <div>
                  <strong>Crew:</strong> {veh.crewLabel}
                </div>
                <div className="tabular">
                  <strong>Load / Capacity:</strong> {veh.currentLoadKg.toLocaleString()} /{' '}
                  {veh.maxCapacityKg.toLocaleString()} kg
                </div>
                <div>
                  <strong>Location:</strong> {veh.locationLabel}
                </div>
                {assignedDel && (
                  <div className="tabular">
                    <strong>Assigned Delivery:</strong> {assignedDel.destinationName} (~
                    {assignedDel.etaMinutesEstimate ?? 'TBD'}m est. · {assignedDel.routeRisk})
                  </div>
                )}
                <div>
                  <strong>Last Check-in:</strong> {veh.lastPingMinutesAgo}m ago
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {assignedDel && onRerouteDelivery && assignedDel.routeRisk !== 'Safe' && (
                  <button
                    type="button"
                    className="btn btn-safe btn-sm"
                    onClick={() => {
                      onRerouteDelivery(assignedDel.id);
                      onClose();
                    }}
                  >
                    Reassign Safe Route
                  </button>
                )}
                {veh.assignedDeliveryId && onNavigateToView && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      const delId = veh.assignedDeliveryId;
                      onClose();
                      onNavigateToView('deliveries', delId);
                    }}
                  >
                    View Delivery ({veh.assignedDeliveryId})
                  </button>
                )}
                {!veh.assignedDeliveryId && onNavigateToView && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onClose();
                      onNavigateToView('deliveries');
                    }}
                  >
                    Assign to Delivery
                  </button>
                )}
              </div>
            </>
          );
        })()}

      {selected?.kind === 'delivery' && (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <StatusBadge
              label={selected.data.status}
              tone={toneForDeliveryStatus(selected.data.status)}
            />
            <StatusBadge
              label={`Route Risk: ${selected.data.routeRisk}`}
              tone={
                selected.data.routeRisk === 'Blocked'
                  ? 'danger'
                  : selected.data.routeRisk === 'Caution'
                    ? 'warn'
                    : 'safe'
              }
            />
          </div>
          <div className="banner banner-info">
            <span>
              Estimated travel time: ~{selected.data.etaMinutesEstimate ?? 'TBD'} min
            </span>
          </div>
          <div className="stack-list">
            {selected.data.routeWarnings.map((w, idx) => (
              <div key={idx} className="list-item-card warn">
                {w}
              </div>
            ))}
          </div>
          <div>
            <strong style={{ fontSize: 13 }}>Stops ({selected.data.stops.length})</strong>
            <div className="stack-list" style={{ marginTop: 6 }}>
              {selected.data.stops.map((stp, i) => (
                <div key={stp.id} className="list-item-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>
                      {i + 1}. <strong>{stp.label}</strong>
                    </span>
                    <span className="tabular" style={{ fontSize: 12 }}>
                      +{stp.etaMinutesFromStart}m est. · {stp.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onRerouteDelivery && selected.data.routeRisk !== 'Safe' && (
              <button
                type="button"
                className="btn btn-safe btn-sm"
                onClick={() => {
                  onRerouteDelivery(selected.data.id);
                  onClose();
                }}
              >
                Reassign Route
              </button>
            )}
            {onNavigateToView && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const id = selected.data.id;
                  onClose();
                  onNavigateToView('deliveries', id);
                }}
              >
                View Delivery
              </button>
            )}
            {orders.find((o) => o.id === selected.data.orderId) && (
              <span className="badge neutral">Order {selected.data.orderId}</span>
            )}
          </div>
        </>
      )}
    </DetailDrawer>
  );
};
