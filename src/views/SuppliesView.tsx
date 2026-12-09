import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Building2, PackagePlus, Search } from 'lucide-react';
import type {
  DataFeed,
  DeliveryMission,
  InventoryItem,
  MapLocationNode,
  OrderStatus,
  ReliefOrder,
  Supplier,
  SupplyCategory,
} from '../types/reliefgrid';
import {
  calculateOrderWeight,
  getNetAvailableQty,
  getStockStatus,
  validateOrderDraft,
} from '../engine/coordinationEngine';
import { DetailDrawer } from '../components/DetailDrawer';
import { EmptyPanel, StatusBadge, toneForOrderStatus } from '../components/StatusBadge';

interface SuppliesViewProps {
  suppliers: Supplier[];
  inventory: InventoryItem[];
  orders: ReliefOrder[];
  deliveries: DeliveryMission[];
  locations: MapLocationNode[];
  feeds: DataFeed[];
  focusedRecordId: string | null;
  onClearFocus: () => void;
  onCreateOrder: (params: {
    supplierId: string;
    destinationId: string;
    requestId?: string;
    lines: { inventoryItemId: string; quantity: number }[];
    initialStatus: Extract<OrderStatus, 'Draft' | 'Awaiting Approval' | 'Reserved'>;
    notes: string;
  }) => { ok: boolean; error?: string };
  onUpdateOrderStatus: (orderId: string, nextStatus: OrderStatus) => void;
}

const CATEGORIES: SupplyCategory[] = [
  'Clean Water',
  'Food Kits',
  'Medical Supplies',
  'Shelter Kits',
  'Hygiene Kits',
];

export const SuppliesView: React.FC<SuppliesViewProps> = ({
  suppliers,
  inventory,
  orders,
  deliveries,
  locations,
  feeds,
  focusedRecordId,
  onClearFocus,
  onCreateOrder,
  onUpdateOrderStatus,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'name' | 'available' | 'reserved' | 'net'>('net');
  const [sortAsc, setSortAsc] = useState(false);

  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  // Order draft state
  const openSuppliers = suppliers.filter((s) => s.operatingStatus !== 'Closed');
  const [draftSupplierId, setDraftSupplierId] = useState(openSuppliers[0]?.id ?? suppliers[0]?.id ?? '');
  const [draftDestId, setDraftDestId] = useState(
    locations.find((l) => l.kind === 'destination')?.id ?? '',
  );
  const [draftRequestId, setDraftRequestId] = useState('');
  const [draftQuantities, setDraftQuantities] = useState<Record<string, number>>({});
  const [draftStatus, setDraftStatus] =
    useState<Extract<OrderStatus, 'Draft' | 'Awaiting Approval' | 'Reserved'>>('Awaiting Approval');
  const [draftNotes, setDraftNotes] = useState('');

  useEffect(() => {
    if (!focusedRecordId) return;
    const matchedSup = suppliers.find((s) => s.id === focusedRecordId);
    if (matchedSup) {
      setSelectedSupplierId(matchedSup.id);
      onClearFocus();
      return;
    }
    const matchedItem = inventory.find((i) => i.id === focusedRecordId);
    if (matchedItem) {
      setSelectedSupplierId(matchedItem.supplierId);
      onClearFocus();
    }
  }, [focusedRecordId, suppliers, inventory, onClearFocus]);

  const enrichedInventory = useMemo(() => {
    return inventory
      .map((item) => {
        const supplier = suppliers.find((s) => s.id === item.supplierId);
        const status = getStockStatus(item, supplier);
        const net = getNetAvailableQty(item);
        return { item, supplier, status, net };
      })
      .filter(({ item, supplier, status }) => {
        if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
        if (statusFilter !== 'ALL' && status !== statusFilter) return false;
        if (supplierFilter !== 'ALL' && item.supplierId !== supplierFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const hit =
            item.name.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            (supplier?.name.toLowerCase().includes(q) ?? false) ||
            (supplier?.locationName.toLowerCase().includes(q) ?? false);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        switch (sortBy) {
          case 'name':
            return a.item.name.localeCompare(b.item.name) * dir;
          case 'available':
            return (a.item.availableQty - b.item.availableQty) * dir;
          case 'reserved':
            return (a.item.reservedQty - b.item.reservedQty) * dir;
          case 'net':
          default:
            return (a.net - b.net) * dir;
        }
      });
  }, [inventory, suppliers, categoryFilter, statusFilter, supplierFilter, search, sortBy, sortAsc]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortAsc((a) => !a);
    } else {
      setSortBy(col);
      setSortAsc(col === 'name');
    }
  };

  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId);
  const selectedSupplierItems = inventory.filter((i) => i.supplierId === selectedSupplierId);
  const selectedSupplierOrders = orders.filter((o) => o.supplierId === selectedSupplierId);

  // Order draft validation
  const draftSupplier = suppliers.find((s) => s.id === draftSupplierId);
  const draftSupplierItems = inventory.filter((i) => i.supplierId === draftSupplierId);
  const requestedLines = draftSupplierItems.map((item) => ({
    item,
    quantity: draftQuantities[item.id] ?? 0,
  }));
  const draftValidation = validateOrderDraft(draftSupplier, requestedLines, feeds);
  const draftWeightKg = calculateOrderWeight(
    requestedLines
      .filter((l) => l.quantity > 0)
      .map((l) => ({
        inventoryItemId: l.item.id,
        itemName: l.item.name,
        category: l.item.category,
        quantity: l.quantity,
        unit: l.item.unit,
        weightPerUnitKg: l.item.weightPerUnitKg,
      })),
  );

  const handleOpenOrderModal = (preselectedSupplierId?: string) => {
    const supId = preselectedSupplierId || openSuppliers[0]?.id || suppliers[0]?.id || '';
    setDraftSupplierId(supId);
    setDraftQuantities({});
    setDraftNotes('');
    setOrderModalOpen(true);
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateOrder({
      supplierId: draftSupplierId,
      destinationId: draftDestId,
      requestId: draftRequestId || undefined,
      lines: requestedLines
        .filter((l) => l.quantity > 0)
        .map((l) => ({ inventoryItemId: l.item.id, quantity: l.quantity })),
      initialStatus: draftStatus,
      notes: draftNotes,
    });
    if (res.ok) {
      setOrderModalOpen(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Supplier Cards Strip */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Building2 size={16} />
              Regional Suppliers ({suppliers.length})
            </h2>
            <div className="card-subtitle">
              Click any supplier to inspect confirmation time, stock levels, and associated relief orders
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleOpenOrderModal()}
          >
            <PackagePlus size={14} /> Create Draft Relief Order
          </button>
        </div>
        <div className="card-body">
          <div className="grid-3">
            {suppliers.map((sup) => {
              const items = inventory.filter((i) => i.supplierId === sup.id);
              const totalNet = items.reduce((s, i) => s + getNetAvailableQty(i), 0);
              const tone =
                sup.operatingStatus === 'Closed'
                  ? 'danger'
                  : sup.operatingStatus === 'Limited'
                    ? 'warn'
                    : 'safe';
              return (
                <button
                  key={sup.id}
                  type="button"
                  className={`list-item-card clickable ${
                    sup.operatingStatus === 'Closed' ? 'urgent' : ''
                  }`}
                  style={{ textAlign: 'left' }}
                  onClick={() => setSelectedSupplierId(sup.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: 13.5 }}>{sup.name}</strong>
                    <StatusBadge label={sup.operatingStatus} tone={tone} />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {sup.locationName} · Confirmed {sup.lastConfirmationMinutesAgo}m ago
                    {sup.lastConfirmationMinutesAgo > 15 && ' (STALE)'}
                  </div>
                  <div className="tabular" style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {items.length} SKU{items.length === 1 ? '' : 's'} · {totalNet.toLocaleString()} net units
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Regional Supply Inventory</h2>
            <div className="card-subtitle">
              Search, filter, and sort across essential relief categories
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
                style={{ paddingLeft: 28, width: 200 }}
                placeholder="Search item or supplier..."
                aria-label="Search inventory"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select select-sm"
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              className="select select-sm"
              aria-label="Filter by stock status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Stock Statuses</option>
              <option value="Healthy">Healthy</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Unavailable">Unavailable</option>
            </select>

            <select
              className="select select-sm"
              aria-label="Filter by supplier"
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
            >
              <option value="ALL">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          {enrichedInventory.length === 0 ? (
            <div style={{ padding: 16 }}>
              <EmptyPanel
                title="No matching inventory items"
                description="Try clearing search or category filters."
              />
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ border: 'none', padding: 0, background: 'transparent' }}
                      onClick={() => toggleSort('name')}
                    >
                      Item &amp; Category <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>Supplier &amp; Location</th>
                  <th>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ border: 'none', padding: 0, background: 'transparent' }}
                      onClick={() => toggleSort('available')}
                    >
                      On Hand <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ border: 'none', padding: 0, background: 'transparent' }}
                      onClick={() => toggleSort('reserved')}
                    >
                      Reserved <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ border: 'none', padding: 0, background: 'transparent' }}
                      onClick={() => toggleSort('net')}
                    >
                      Net Available <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>Status</th>
                  <th>Confirmed</th>
                </tr>
              </thead>
              <tbody>
                {enrichedInventory.map(({ item, supplier, status, net }) => (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {item.category} · {item.weightPerUnitKg} kg/{item.unit}
                      </div>
                    </td>
                    <td>
                      {supplier ? (
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            textAlign: 'left',
                            color: 'var(--accent)',
                            fontWeight: 600,
                          }}
                          onClick={() => setSelectedSupplierId(supplier.id)}
                        >
                          {supplier.name}
                        </button>
                      ) : (
                        '—'
                      )}
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {supplier?.locationName}
                      </div>
                    </td>
                    <td className="tabular">
                      {item.availableQty.toLocaleString()} {item.unit}
                    </td>
                    <td className="tabular">
                      {item.reservedQty.toLocaleString()} {item.unit}
                    </td>
                    <td className="tabular" style={{ fontWeight: 700 }}>
                      {net.toLocaleString()} {item.unit}
                    </td>
                    <td>
                      <StatusBadge
                        label={status}
                        tone={
                          status === 'Healthy'
                            ? 'safe'
                            : status === 'Low Stock'
                              ? 'warn'
                              : 'danger'
                        }
                      />
                    </td>
                    <td className="tabular" style={{ fontSize: 12.5 }}>
                      {item.lastConfirmedMinutesAgo}m ago
                      {item.lastConfirmedMinutesAgo > 15 && (
                        <div style={{ color: 'var(--warn-fg)', fontWeight: 600 }}>Stale</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Relief Orders Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Relief Orders ({orders.length})</h2>
            <div className="card-subtitle">
              Track Draft, Awaiting Approval, Reserved, Dispatched, Delivered, and Cancelled orders
            </div>
          </div>
        </div>
        <div className="table-wrap">
          {orders.length === 0 ? (
            <div style={{ padding: 16 }}>
              <EmptyPanel
                title="No relief orders yet"
                description="Create a draft order from available regional stock."
              />
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Supplier → Destination</th>
                  <th>Items &amp; Weight</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Workflow Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => {
                  const sup = suppliers.find((s) => s.id === ord.supplierId);
                  const dest = locations.find((l) => l.id === ord.destinationId);
                  return (
                    <tr key={ord.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {ord.id}
                        {ord.requestId && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            Req: {ord.requestId}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{sup?.name ?? ord.supplierId}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          → {dest?.name ?? ord.destinationId}
                        </div>
                      </td>
                      <td>
                        <div>
                          {ord.items
                            .map((i) => `${i.quantity} ${i.unit} ${i.itemName}`)
                            .join(', ')}
                        </div>
                        <div className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          Total weight: {ord.totalWeightKg.toLocaleString()} kg
                        </div>
                      </td>
                      <td>
                        <StatusBadge label={ord.status} tone={toneForOrderStatus(ord.status)} />
                      </td>
                      <td style={{ fontSize: 12.5 }}>
                        <div className="tabular">{ord.createdAtLabel}</div>
                        <div style={{ color: 'var(--text-muted)' }}>{ord.createdBy}</div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {ord.status === 'Draft' && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onUpdateOrderStatus(ord.id, 'Awaiting Approval')}
                            >
                              Submit for Approval
                            </button>
                          )}
                          {(ord.status === 'Draft' || ord.status === 'Awaiting Approval') && (
                            <button
                              type="button"
                              className="btn btn-safe btn-sm"
                              onClick={() => onUpdateOrderStatus(ord.id, 'Reserved')}
                            >
                              Approve &amp; Reserve
                            </button>
                          )}
                          {ord.status === 'Reserved' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onUpdateOrderStatus(ord.id, 'Dispatched')}
                            >
                              Mark Dispatched
                            </button>
                          )}
                          {ord.status === 'Dispatched' && (
                            <button
                              type="button"
                              className="btn btn-safe btn-sm"
                              onClick={() => onUpdateOrderStatus(ord.id, 'Delivered')}
                            >
                              Mark Delivered
                            </button>
                          )}
                          {ord.status !== 'Delivered' && ord.status !== 'Cancelled' && (
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => onUpdateOrderStatus(ord.id, 'Cancelled')}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Supplier Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedSupplier)}
        onClose={() => setSelectedSupplierId(null)}
        title={selectedSupplier?.name ?? ''}
        subtitle={
          selectedSupplier
            ? `${selectedSupplier.id} · ${selectedSupplier.locationName}`
            : undefined
        }
      >
        {selectedSupplier && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <StatusBadge
                label={`Status: ${selectedSupplier.operatingStatus}`}
                tone={
                  selectedSupplier.operatingStatus === 'Closed'
                    ? 'danger'
                    : selectedSupplier.operatingStatus === 'Limited'
                      ? 'warn'
                      : 'safe'
                }
              />
              <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Last confirmed {selectedSupplier.lastConfirmationMinutesAgo}m ago
              </span>
            </div>

            <div className="list-item-card">
              <strong>Operational Note:</strong>
              <span>{selectedSupplier.contactNote}</span>
            </div>

            <div>
              <strong style={{ fontSize: 13 }}>Supplier Stock ({selectedSupplierItems.length})</strong>
              <div className="stack-list" style={{ marginTop: 6 }}>
                {selectedSupplierItems.map((item) => {
                  const net = getNetAvailableQty(item);
                  const st = getStockStatus(item, selectedSupplier);
                  return (
                    <div key={item.id} className="list-item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{item.name}</strong>
                        <StatusBadge
                          label={st}
                          tone={st === 'Healthy' ? 'safe' : st === 'Low Stock' ? 'warn' : 'danger'}
                        />
                      </div>
                      <div className="tabular" style={{ fontSize: 12.5 }}>
                        Net available: <strong>{net}</strong> {item.unit} (On hand: {item.availableQty} · Reserved:{' '}
                        {item.reservedQty})
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <strong style={{ fontSize: 13 }}>
                Associated Relief Orders ({selectedSupplierOrders.length})
              </strong>
              <div className="stack-list" style={{ marginTop: 6 }}>
                {selectedSupplierOrders.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    No relief orders linked to this supplier yet.
                  </div>
                ) : (
                  selectedSupplierOrders.map((o) => (
                    <div key={o.id} className="list-item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong className="mono">{o.id}</strong>
                        <StatusBadge label={o.status} tone={toneForOrderStatus(o.status)} />
                      </div>
                      <div style={{ fontSize: 12.5 }}>
                        {o.items.map((i) => `${i.quantity} ${i.unit} ${i.itemName}`).join(', ')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {selectedSupplier.operatingStatus !== 'Closed' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const id = selectedSupplier.id;
                  setSelectedSupplierId(null);
                  handleOpenOrderModal(id);
                }}
              >
                <PackagePlus size={15} /> Draft Order from {selectedSupplier.name}
              </button>
            )}
          </>
        )}
      </DetailDrawer>

      {/* Create Draft Relief Order Modal */}
      {orderModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Create Draft Relief Order"
        >
          <div className="modal-panel">
            <div className="drawer-header">
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>Create Draft Relief Order</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Validates against net available demo stock before saving
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setOrderModalOpen(false)}
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="drawer-body">
              <div className="grid-2">
                <label className="form-label">
                  Supplier
                  <select
                    className="select"
                    value={draftSupplierId}
                    onChange={(e) => {
                      setDraftSupplierId(e.target.value);
                      setDraftQuantities({});
                    }}
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.operatingStatus})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-label">
                  Destination
                  <select
                    className="select"
                    value={draftDestId}
                    onChange={(e) => setDraftDestId(e.target.value)}
                  >
                    {locations
                      .filter((l) => l.kind === 'destination')
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <div className="grid-2">
                <label className="form-label">
                  Link Delivery Request (Optional)
                  <select
                    className="select"
                    value={draftRequestId}
                    onChange={(e) => setDraftRequestId(e.target.value)}
                  >
                    <option value="">Standalone Order</option>
                    {deliveries.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.id}: {d.destinationName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-label">
                  Initial Order Status
                  <select
                    className="select"
                    value={draftStatus}
                    onChange={(e) =>
                      setDraftStatus(
                        e.target.value as Extract<
                          OrderStatus,
                          'Draft' | 'Awaiting Approval' | 'Reserved'
                        >,
                      )
                    }
                  >
                    <option value="Draft">Draft</option>
                    <option value="Awaiting Approval">Awaiting Approval</option>
                    <option value="Reserved">Reserved (Immediate Demo Hold)</option>
                  </select>
                </label>
              </div>

              <div>
                <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 6 }}>
                  Supply Quantities ({draftSupplier?.name})
                </div>
                <div className="stack-list">
                  {draftSupplierItems.map((item) => {
                    const net = getNetAvailableQty(item);
                    const qty = draftQuantities[item.id] ?? 0;
                    const over = qty > net;
                    return (
                      <div key={item.id} className="list-item-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <div>
                            <div style={{ fontWeight: 600 }}>{item.name}</div>
                            <div className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              Net available: {net} {item.unit} · {item.weightPerUnitKg} kg/{item.unit}
                            </div>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(net, 9999)}
                            aria-label={`Quantity for ${item.name}`}
                            className="input input-sm tabular"
                            style={{
                              width: 96,
                              borderColor: over ? 'var(--danger-fg)' : undefined,
                            }}
                            value={qty}
                            onChange={(e) =>
                              setDraftQuantities((prev) => ({
                                ...prev,
                                [item.id]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <label className="form-label">
                Operational Notes
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Priority cold-chain loading instructions"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                />
              </label>

              {draftValidation.warnings.map((w, i) => (
                <div key={i} className="banner banner-warn">
                  {w}
                </div>
              ))}
              {draftValidation.errors.map((err, i) => (
                <div key={i} className="banner banner-danger">
                  {err}
                </div>
              ))}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 6,
                }}
              >
                <span className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>
                  Estimated Weight: {draftWeightKg.toLocaleString()} kg
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setOrderModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!draftValidation.valid}
                  >
                    Save Order
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
