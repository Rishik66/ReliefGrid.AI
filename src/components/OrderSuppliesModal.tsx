/**
 * Modal dialog for creating and validating a new warehouse relief order.
 */
import React from 'react';
import type {
  DeliveryMission,
  InventoryItem,
  MapLocationNode,
  OrderStatus,
  Supplier,
} from '../types/emergency';
import { getNetAvailableQty } from '../engine/coordinationEngine';

interface OrderSuppliesModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  suppliers: Supplier[];
  locations: MapLocationNode[];
  deliveries: DeliveryMission[];
  draftSupplierId: string;
  onChangeSupplierId: (id: string) => void;
  draftDestId: string;
  onChangeDestId: (id: string) => void;
  draftRequestId: string;
  onChangeRequestId: (id: string) => void;
  draftStatus: Extract<OrderStatus, 'Draft' | 'Awaiting Approval' | 'Reserved'>;
  onChangeStatus: (status: Extract<OrderStatus, 'Draft' | 'Awaiting Approval' | 'Reserved'>) => void;
  draftSupplier?: Supplier;
  draftSupplierItems: InventoryItem[];
  draftQuantities: Record<string, number>;
  onChangeQuantity: (itemId: string, qty: number) => void;
  draftNotes: string;
  onChangeNotes: (notes: string) => void;
  draftValidation: { valid: boolean; errors: string[]; warnings: string[] };
  draftWeightKg: number;
}

export const OrderSuppliesModal: React.FC<OrderSuppliesModalProps> = ({
  open,
  onClose,
  onSubmit,
  suppliers,
  locations,
  deliveries,
  draftSupplierId,
  onChangeSupplierId,
  draftDestId,
  onChangeDestId,
  draftRequestId,
  onChangeRequestId,
  draftStatus,
  onChangeStatus,
  draftSupplier,
  draftSupplierItems,
  draftQuantities,
  onChangeQuantity,
  draftNotes,
  onChangeNotes,
  draftValidation,
  draftWeightKg,
}) => {
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Create Draft Relief Order"
    >
      <div className="modal-panel">
        <div className="drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>Order Supplies</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Checks available warehouse stock before saving your order
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close order modal"
          >
            Close
          </button>
        </div>

        <form onSubmit={onSubmit} className="drawer-body">
          <div className="grid-2">
            <label className="form-label">
              Supplier
              <select
                className="select"
                value={draftSupplierId}
                onChange={(e) => onChangeSupplierId(e.target.value)}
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
                onChange={(e) => onChangeDestId(e.target.value)}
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
                onChange={(e) => onChangeRequestId(e.target.value)}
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
                  onChangeStatus(
                    e.target.value as Extract<
                      OrderStatus,
                      'Draft' | 'Awaiting Approval' | 'Reserved'
                    >,
                  )
                }
              >
                <option value="Draft">Draft</option>
                <option value="Awaiting Approval">Needs Approval</option>
                <option value="Reserved">Reserve Stock Now</option>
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
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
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
                          onChangeQuantity(
                            item.id,
                            Math.max(0, Math.floor(Number(e.target.value) || 0)),
                          )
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
              maxLength={240}
              placeholder="e.g. Priority cold-chain loading instructions"
              value={draftNotes}
              onChange={(e) => onChangeNotes(e.target.value)}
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
              <button type="button" className="btn" onClick={onClose}>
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
  );
};
