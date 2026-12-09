/**
 * Operational KPI summary grid for the Home Overview dashboard.
 */
import React from 'react';
import { AlertTriangle, Package, Truck } from 'lucide-react';

interface KpiGridProps {
  totalNetAvailable: number;
  totalReserved: number;
  atRiskCount: number;
  activeDeliveriesCount: number;
  delayedDeliveriesCount: number;
  needsHelpCount: number;
  availableVehiclesCount: number;
  inTransitVehiclesCount: number;
  totalVehiclesCount: number;
  closedRoadsCount: number;
  hazardsCount: number;
  alertsCount: number;
}

export const KpiGrid: React.FC<KpiGridProps> = ({
  totalNetAvailable,
  totalReserved,
  atRiskCount,
  activeDeliveriesCount,
  delayedDeliveriesCount,
  needsHelpCount,
  availableVehiclesCount,
  inTransitVehiclesCount,
  totalVehiclesCount,
  closedRoadsCount,
  hazardsCount,
  alertsCount,
}) => (
  <div className="kpi-grid">
    <div className="kpi-card">
      <div className="kpi-label">
        <span>Supplies Ready to Send</span>
        <Package size={15} color="var(--safe-fg)" aria-hidden="true" />
      </div>
      <div className="kpi-value tabular">
        {totalNetAvailable.toLocaleString()}{' '}
        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
          items
        </span>
      </div>
      <div className="kpi-detail tabular">
        {totalReserved.toLocaleString()} packed ·{' '}
        <span
          style={{
            color: atRiskCount > 0 ? 'var(--warn-fg)' : 'var(--ok-fg)',
            fontWeight: 600,
          }}
        >
          {atRiskCount} running low
        </span>
      </div>
    </div>

    <div className="kpi-card">
      <div className="kpi-label">
        <span>Deliveries</span>
        <Truck size={15} color="var(--info-fg)" aria-hidden="true" />
      </div>
      <div className="kpi-value tabular">
        {activeDeliveriesCount}{' '}
        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
          in progress
        </span>
      </div>
      <div className="kpi-detail tabular">
        <span
          style={{
            color: delayedDeliveriesCount > 0 ? 'var(--danger-fg)' : 'inherit',
            fontWeight: 600,
          }}
        >
          {delayedDeliveriesCount} delayed
        </span>{' '}
        · {needsHelpCount} waiting for a driver
      </div>
    </div>

    <div className="kpi-card">
      <div className="kpi-label">
        <span>Trucks &amp; Vans</span>
        <Truck size={15} color="var(--ok-fg)" aria-hidden="true" />
      </div>
      <div className="kpi-value tabular">
        {availableVehiclesCount}{' '}
        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-muted)' }}>
          free
        </span>
      </div>
      <div className="kpi-detail tabular">
        {inTransitVehiclesCount} on the road · {totalVehiclesCount} total
      </div>
    </div>

    <div className="kpi-card">
      <div className="kpi-label">
        <span>Closed Roads</span>
        <AlertTriangle size={15} color="var(--warn-fg)" aria-hidden="true" />
      </div>
      <div className="kpi-value tabular">{closedRoadsCount}</div>
      <div className="kpi-detail">
        {hazardsCount} danger areas · {alertsCount} active alerts
      </div>
    </div>
  </div>
);
