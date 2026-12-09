import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Search, Truck } from 'lucide-react';
import type {
  AgentProfile,
  DeliveryMission,
  DeliveryStatus,
  InventoryItem,
  MapLocationNode,
  PriorityLevel,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';
import { validateVehicleAssignment } from '../engine/coordinationEngine';
import { sanitizeText, validateQuantityInput } from '../services/validators';
import { DetailDrawer } from '../components/DetailDrawer';
import { EmptyPanel, StatusBadge } from '../components/StatusBadge';
import { toneForDeliveryStatus } from '../components/statusTones';

interface DeliveriesViewProps {
  deliveries: DeliveryMission[];
  vehicles: Vehicle[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  locations: MapLocationNode[];
  agents: AgentProfile[];
  focusedRecordId: string | null;
  onClearFocus: () => void;
  onCreateRequest: (params: {
    title: string;
    destinationId: string;
    priority: PriorityLevel;
    inventoryItemId: string;
    quantity: number;
  }) => { ok: boolean; error?: string };
  onAssignVehicle: (deliveryId: string, vehicleId: string) => { ok: boolean; error?: string };
  onUpdateStatus: (deliveryId: string, nextStatus: DeliveryStatus) => void;
}

const ALL_STATUSES: DeliveryStatus[] = [
  'Unassigned',
  'Planned',
  'Awaiting Approval',
  'Ready',
  'In Transit',
  'Delayed',
  'Delivered',
  'Cancelled',
];

export const DeliveriesView: React.FC<DeliveriesViewProps> = ({
  deliveries,
  vehicles,
  suppliers,
  inventory,
  locations,
  agents,
  focusedRecordId,
  onClearFocus,
  onCreateRequest,
  onAssignVehicle,
  onUpdateStatus,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null);
  const [vehicleSelection, setVehicleSelection] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);

  // Create request form
  const destinations = locations.filter((l) => l.kind === 'destination');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDestId, setReqDestId] = useState(destinations[0]?.id ?? '');
  const [reqPriority, setReqPriority] = useState<PriorityLevel>('High');
  const [reqItemId, setReqItemId] = useState(inventory[0]?.id ?? '');
  const [reqQty, setReqQty] = useState(30);

  const effectiveDeliveryId = useMemo(
    () =>
      selectedDeliveryId ??
      (focusedRecordId && deliveries.some((d) => d.id === focusedRecordId)
        ? focusedRecordId
        : null),
    [selectedDeliveryId, focusedRecordId, deliveries],
  );

  const filtered = useMemo(() => {
    return deliveries.filter((d) => {
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && d.priority !== priorityFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          d.id.toLowerCase().includes(q) ||
          d.title.toLowerCase().includes(q) ||
          d.destinationName.toLowerCase().includes(q) ||
          (d.supplierName?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [deliveries, statusFilter, priorityFilter, search]);

  const selectedDelivery = deliveries.find((d) => d.id === effectiveDeliveryId);
  const selectedAgent = agents.find((a) => a.id === selectedDelivery?.responsibleAgent);
  const assignedVehicle = vehicles.find((v) => v.id === selectedDelivery?.vehicleId);

  const candidateVehicle = vehicles.find((v) => v.id === vehicleSelection);
  const assignmentCheck = selectedDelivery
    ? validateVehicleAssignment(
        candidateVehicle,
        selectedDelivery.totalWeightKg,
        selectedDelivery.id,
      )
    : null;

  const handleOpenDetail = (del: DeliveryMission) => {
    setSelectedDeliveryId(del.id);
    setVehicleSelection(del.vehicleId ?? '');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyCheck = validateQuantityInput(reqQty, 50000);
    if (!qtyCheck.ok) return;
    const res = onCreateRequest({
      title: sanitizeText(reqTitle, 140),
      destinationId: reqDestId,
      priority: reqPriority,
      inventoryItemId: reqItemId,
      quantity: qtyCheck.value,
    });
    if (res.ok) {
      setCreateOpen(false);
      setReqTitle('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Truck size={16} />
              Deliveries ({deliveries.length})
            </h2>
            <div className="card-subtitle">
              Click any delivery to pick a truck, see stops, or mark it delivered
            </div>
          </div>

          <div className="filter-bar">
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{ position: 'absolute', left: 9, top: 9, color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                className="input input-sm"
                style={{ paddingLeft: 28, width: 195 }}
                placeholder="Search ID, site, supply..."
                aria-label="Search deliveries"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select select-sm"
              aria-label="Filter deliveries by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              className="select select-sm"
              aria-label="Filter deliveries by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="ALL">All Priorities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Standard">Standard</option>
            </select>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={14} /> New Request
            </button>
          </div>
        </div>

        <div className="table-wrap">
          {filtered.length === 0 ? (
            <div style={{ padding: 16 }}>
              <EmptyPanel
                title="No delivery missions match these filters"
                description="Reset filters or create a new relief request."
              />
            </div>
          ) : (
              <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Delivery</th>
                  <th scope="col">Going To</th>
                  <th scope="col">Items</th>
                  <th scope="col">Truck &amp; Warehouse</th>
                  <th scope="col">Time &amp; Road</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((del) => {
                  const veh = vehicles.find((v) => v.id === del.vehicleId);
                  return (
                    <tr
                      key={del.id}
                      className={selectedDeliveryId === del.id ? 'row-selected' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => handleOpenDetail(del)}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                          <StatusBadge
                            label={del.priority === 'Critical' ? 'Urgent' : del.priority}
                            tone={
                              del.priority === 'Critical'
                                ? 'danger'
                                : del.priority === 'High'
                                  ? 'warn'
                                  : 'neutral'
                            }
                            withIcon={false}
                          />
                        </div>
                        <div style={{ fontWeight: 600 }}>{del.title}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{del.destinationName}</div>
                        <div className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {del.affectedPopulation.toLocaleString()} people
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5 }}>
                          {del.items.map((i) => `${i.quantity} ${i.unit} ${i.itemName}`).join('; ')}
                        </div>
                        <div className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {del.totalWeightKg.toLocaleString()} kg
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {veh ? veh.callsign : 'Needs driver'}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {del.supplierName ?? 'Warehouse needed'}
                        </div>
                      </td>
                      <td>
                        <div className="tabular" style={{ fontWeight: 600 }}>
                          {del.etaMinutesEstimate !== null
                            ? `~${del.etaMinutesEstimate} min`
                            : 'Not started'}
                        </div>
                        <div style={{ marginTop: 3 }}>
                          <StatusBadge
                            label={del.routeRisk === 'Blocked' ? 'Road Blocked' : del.routeRisk === 'Caution' ? 'Caution' : 'Road Clear'}
                            tone={
                              del.routeRisk === 'Blocked'
                                ? 'danger'
                                : del.routeRisk === 'Caution'
                                  ? 'warn'
                                  : 'safe'
                            }
                          />
                        </div>
                      </td>
                      <td>
                        <StatusBadge
                          label={
                            del.status === 'Unassigned'
                              ? 'Needs Driver'
                              : del.status === 'Awaiting Approval'
                                ? 'Needs Approval'
                                : del.status === 'In Transit'
                                  ? 'On the Way'
                                  : del.status === 'Ready'
                                    ? 'Ready to Go'
                                    : del.status
                          }
                          tone={toneForDeliveryStatus(del.status)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Delivery Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedDelivery)}
        onClose={() => {
          setSelectedDeliveryId(null);
          onClearFocus();
        }}
        title={selectedDelivery ? `${selectedDelivery.id}: ${selectedDelivery.title}` : ''}
        subtitle={
          selectedDelivery
            ? `${selectedDelivery.destinationName}${selectedAgent ? ' · ReliefGrid AI' : ''}`
            : undefined
        }
      >
        {selectedDelivery && (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <StatusBadge
                label={selectedDelivery.status}
                tone={toneForDeliveryStatus(selectedDelivery.status)}
              />
              <StatusBadge
                label={`Priority: ${selectedDelivery.priority}`}
                tone={
                  selectedDelivery.priority === 'Critical'
                    ? 'danger'
                    : selectedDelivery.priority === 'High'
                      ? 'warn'
                      : 'neutral'
                }
              />
              <StatusBadge
                label={`Confidence: ${selectedDelivery.confidencePct}%`}
                tone={selectedDelivery.confidencePct < 70 ? 'warn' : 'safe'}
              />
            </div>

            {/* Warnings */}
            {(selectedDelivery.affectedByStaleFeed ||
              selectedDelivery.routeRisk !== 'Safe' ||
              selectedDelivery.routeWarnings.length > 0) && (
              <div className="stack-list">
                {selectedDelivery.routeWarnings.map((w, idx) => (
                  <div
                    key={idx}
                    className={`banner ${
                      selectedDelivery.routeRisk === 'Blocked' ? 'banner-danger' : 'banner-warn'
                    }`}
                  >
                    <span style={{ display: 'inline-flex', gap: 6 }}>
                      <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{w}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Cargo & Supplier Summary */}
            <div className="list-item-card">
              <div>
                <strong>Warehouse:</strong>{' '}
                {selectedDelivery.supplierName ?? 'Not picked yet'}
              </div>
              <div className="tabular">
                <strong>Total Weight:</strong> {selectedDelivery.totalWeightKg.toLocaleString()} kg
              </div>
              <div>
                <strong>Estimated Time:</strong>{' '}
                {selectedDelivery.etaMinutesEstimate !== null
                  ? `About ${selectedDelivery.etaMinutesEstimate} minutes`
                  : 'Not started yet'}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {selectedDelivery.items
                  .map((i) => `${i.quantity} ${i.unit} ${i.itemName}`)
                  .join(' · ')}
              </div>
            </div>

            {/* Assign / Reassign Vehicle */}
            <div className="list-item-card">
              <strong style={{ fontSize: 13 }}>Assign / Reassign Vehicle</strong>
              {assignedVehicle && (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Currently assigned: <strong>{assignedVehicle.callsign}</strong> (
                  {assignedVehicle.currentLoadKg.toLocaleString()} /{' '}
                  {assignedVehicle.maxCapacityKg.toLocaleString()} kg)
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <select
                  className="select select-sm"
                  style={{ flex: 1 }}
                  aria-label="Select vehicle for delivery"
                  value={vehicleSelection}
                  onChange={(e) => setVehicleSelection(e.target.value)}
                >
                  <option value="">Choose a vehicle...</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.callsign} ({v.status}, max {v.maxCapacityKg.toLocaleString()} kg)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!assignmentCheck?.valid}
                  onClick={() => onAssignVehicle(selectedDelivery.id, vehicleSelection)}
                >
                  Assign
                </button>
              </div>
              {vehicleSelection && assignmentCheck && !assignmentCheck.valid && (
                <div style={{ color: 'var(--danger-fg)', fontSize: 12.5, marginTop: 4 }}>
                  {assignmentCheck.errors.join(' ')}
                </div>
              )}
              {vehicleSelection && assignmentCheck?.warnings.map((w, i) => (
                <div key={i} style={{ color: 'var(--warn-fg)', fontSize: 12.5, marginTop: 4 }}>
                  {w}
                </div>
              ))}
            </div>

            {/* Route Stops */}
            <div>
              <strong style={{ fontSize: 13 }}>
                Proposed Route Stops ({selectedDelivery.stops.length})
              </strong>
              <div className="stack-list" style={{ marginTop: 6 }}>
                {selectedDelivery.stops.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    No route stops planned yet. Ask ReliefGrid AI or assign a truck manually.
                  </div>
                ) : (
                  selectedDelivery.stops.map((stp, i) => (
                    <div key={stp.id} className="list-item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span>
                          {i + 1}. <strong>{stp.label}</strong>
                        </span>
                        <span className="tabular" style={{ fontSize: 12 }}>
                          +{stp.etaMinutesFromStart}m est. · {stp.status}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Status Transitions */}
            <div className="list-item-card">
              <strong style={{ fontSize: 13 }}>Mission Status Actions</strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                {(['Planned', 'Ready', 'In Transit', 'Delayed', 'Delivered', 'Cancelled'] as DeliveryStatus[])
                  .filter((s) => s !== selectedDelivery.status)
                  .map((nextSt) => (
                    <button
                      key={nextSt}
                      type="button"
                      className={`btn btn-sm ${
                        nextSt === 'Delivered'
                          ? 'btn-safe'
                          : nextSt === 'Cancelled'
                            ? 'btn-danger-outline'
                            : ''
                      }`}
                      onClick={() => onUpdateStatus(selectedDelivery.id, nextSt)}
                    >
                      Mark {nextSt}
                    </button>
                  ))}
              </div>
            </div>

            {/* Mission Timeline */}
            <div>
              <strong style={{ fontSize: 13 }}>Mission Timeline</strong>
              <div className="stack-list" style={{ marginTop: 6 }}>
                {selectedDelivery.timeline.map((t) => (
                  <div key={t.id} className="list-item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <strong>{t.actor}</strong>
                      <span className="tabular" style={{ color: 'var(--text-muted)' }}>
                        {t.timeLabel}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5 }}>{t.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </DetailDrawer>

      {/* Create Request Modal */}
      {createOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Create Delivery Request"
        >
          <div className="modal-panel">
            <div className="drawer-header">
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>Create Relief Delivery Request</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Adds an unassigned request to the triage &amp; dispatch queue
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setCreateOpen(false)}>
                Close
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="drawer-body">
              <label className="form-label">
                Request Title
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Oakridge Clinic Emergency Water Resupply"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                />
              </label>

              <div className="grid-2">
                <label className="form-label">
                  Destination
                  <select
                    className="select"
                    value={reqDestId}
                    onChange={(e) => setReqDestId(e.target.value)}
                  >
                    {destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-label">
                  Priority
                  <select
                    className="select"
                    value={reqPriority}
                    onChange={(e) => setReqPriority(e.target.value as PriorityLevel)}
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Standard">Standard</option>
                  </select>
                </label>
              </div>

              <div className="grid-2">
                <label className="form-label">
                  Requested Supply Item
                  <select
                    className="select"
                    value={reqItemId}
                    onChange={(e) => setReqItemId(e.target.value)}
                  >
                    {inventory.map((i) => {
                      const sup = suppliers.find((s) => s.id === i.supplierId);
                      return (
                        <option key={i.id} value={i.id}>
                          {i.name} ({sup?.name})
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="form-label">
                  Quantity
                  <input
                    type="number"
                    min={1}
                    max={500}
                    className="input tabular"
                    value={reqQty}
                    onChange={(e) => setReqQty(Math.max(1, Number(e.target.value) || 1))}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Add Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
