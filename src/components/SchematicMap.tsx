import React, { useMemo, useRef, useState } from 'react';
import {
  Layers,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DeliveryMission,
  HazardZone,
  InventoryItem,
  MapLocationNode,
  ReliefOrder,
  RoadSegment,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';
import { getNetAvailableQty } from '../engine/coordinationEngine';
import { DetailDrawer } from './DetailDrawer';
import { StatusBadge, toneForDeliveryStatus, toneForSeverity } from './StatusBadge';

export type SelectedMapEntity =
  | { kind: 'hazard'; data: HazardZone }
  | { kind: 'road'; data: RoadSegment }
  | { kind: 'location'; data: MapLocationNode }
  | { kind: 'supplier'; data: Supplier }
  | { kind: 'vehicle'; data: Vehicle }
  | { kind: 'delivery'; data: DeliveryMission };

interface SchematicMapProps {
  incidentName: string;
  lastSyncLabel: string;
  hazards: HazardZone[];
  roads: RoadSegment[];
  locations: MapLocationNode[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  deliveries: DeliveryMission[];
  orders: ReliefOrder[];
  height?: number;
  showFullControls?: boolean;
  onNavigateToView?: (view: 'supplies' | 'deliveries' | 'agents', recordId?: string) => void;
  onRerouteDelivery?: (deliveryId: string) => void;
}

export const SchematicMap: React.FC<SchematicMapProps> = ({
  incidentName,
  lastSyncLabel,
  hazards,
  roads,
  locations,
  suppliers,
  inventory,
  vehicles,
  deliveries,
  orders,
  height = 460,
  showFullControls = false,
  onNavigateToView,
  onRerouteDelivery,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const [layers, setLayers] = useState({
    hazards: true,
    roads: true,
    depots: true,
    suppliers: true,
    destinations: true,
    vehicles: true,
    routes: true,
  });

  const [vehicleFilter, setVehicleFilter] = useState<string>('ALL');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');
  const [selected, setSelected] = useState<SelectedMapEntity | null>(null);

  const fitAll = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const filteredVehicles = useMemo(
    () =>
      vehicles.filter((v) =>
        vehicleFilter === 'ALL' ? true : v.status === vehicleFilter,
      ),
    [vehicles, vehicleFilter],
  );

  const filteredDeliveries = useMemo(
    () =>
      deliveries.filter((d) => {
        if (d.stops.length < 2) return false;
        if (deliveryFilter !== 'ALL' && d.status !== deliveryFilter) return false;
        if (riskFilter !== 'ALL' && d.routeRisk !== riskFilter) return false;
        return true;
      }),
    [deliveries, deliveryFilter, riskFilter],
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-map-interactive="true"]')) {
      return;
    }
    setDragging(true);
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !dragStart.current) return;
    const dx = (e.clientX - dragStart.current.x) / zoom;
    const dy = (e.clientY - dragStart.current.y) / zoom;
    setPan({
      x: Math.max(-350, Math.min(350, dragStart.current.panX + dx)),
      y: Math.max(-220, Math.min(220, dragStart.current.panY + dy)),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStart.current = null;
  };

  const viewWidth = 1000 / zoom;
  const viewHeight = 600 / zoom;
  const viewX = (1000 - viewWidth) / 2 - pan.x;
  const viewY = (600 - viewHeight) / 2 - pan.y;

  const toggleLayer = (key: keyof typeof layers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="map-container">
      <div className="map-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>{incidentName}</strong>
          <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Updated {lastSyncLabel}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.25).toFixed(2)))}
            aria-label="Zoom in map"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
            aria-label="Zoom out map"
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={fitAll}
            title="Reset zoom and pan"
          >
            <Maximize2 size={13} />
            Fit All
          </button>
        </div>
      </div>

      {showFullControls && (
        <div
          style={{
            padding: '8px 12px',
            background: 'var(--bg-surface-subtle)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
              <Layers size={13} /> Layers:
            </span>
            {(
              [
                ['hazards', 'Flood Areas'],
                ['roads', 'Roads'],
                ['depots', 'Hubs'],
                ['suppliers', 'Warehouses'],
                ['vehicles', 'Trucks'],
                ['destinations', 'Drop-offs'],
                ['routes', 'Routes'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={layers[key]}
                  onChange={() => toggleLayer(key)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="filter-bar">
            <select
              aria-label="Filter vehicles by status"
              className="select select-sm"
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
            >
              <option value="ALL">All Vehicles</option>
              <option value="Available">Available</option>
              <option value="In Transit">In Transit</option>
              <option value="Loading">Loading</option>
              <option value="Maintenance">Maintenance</option>
            </select>
            <select
              aria-label="Filter routes by delivery status"
              className="select select-sm"
              value={deliveryFilter}
              onChange={(e) => setDeliveryFilter(e.target.value)}
            >
              <option value="ALL">All Delivery Statuses</option>
              <option value="In Transit">In Transit</option>
              <option value="Delayed">Delayed</option>
              <option value="Ready">Ready</option>
              <option value="Awaiting Approval">Awaiting Approval</option>
            </select>
            <select
              aria-label="Filter routes by risk level"
              className="select select-sm"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
            >
              <option value="ALL">All Risk Levels</option>
              <option value="Safe">Safe</option>
              <option value="Caution">Caution</option>
              <option value="Blocked">Blocked</option>
            </select>
          </div>
        </div>
      )}

      <svg
        className="map-svg"
        style={{ height }}
        viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
        role="img"
        aria-label={`Schematic operational map for ${incidentName}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.12 : -0.12;
          setZoom((z) => Math.max(0.75, Math.min(2.2, +(z + delta).toFixed(2))));
        }}
      >
        <defs>
          <pattern id="grid-bg" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#dbe4ee" strokeWidth="1" />
          </pattern>
        </defs>

        {/* Schematic Canvas & Stylized River */}
        <rect x="-400" y="-300" width="1800" height="1200" fill="#eef3f8" />
        <rect x="0" y="0" width="1000" height="600" fill="url(#grid-bg)" />

        {/* Schematic River Corridor */}
        <path
          d="M 40 390 C 210 385, 360 355, 530 330 C 690 305, 810 285, 960 275"
          fill="none"
          stroke="#bfdbfe"
          strokeWidth="34"
          strokeLinecap="round"
        />
        <text x="85" y="372" fontSize="11" fill="#3b82f6" fontWeight="600">
          Riverbend Basin Channel (Schematic)
        </text>

        {/* Hazard Zone Polygons (rendered under routes/nodes) */}
        {layers.hazards &&
          hazards.map((hz) => {
            const pts = hz.polygon.map((p) => `${p.x},${p.y}`).join(' ');
            const isCrit = hz.severity === 'critical';
            const fill = isCrit
              ? 'rgba(220, 38, 38, 0.18)'
              : hz.severity === 'high'
                ? 'rgba(217, 119, 6, 0.2)'
                : 'rgba(245, 158, 11, 0.14)';
            const stroke = isCrit ? '#b91c1c' : '#b45309';

            return (
              <g
                key={hz.id}
                data-map-interactive="true"
                style={{ cursor: 'pointer' }}
                onClick={() => setSelected({ kind: 'hazard', data: hz })}
              >
                <polygon
                  points={pts}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              </g>
            );
          })}

        {/* Road Network */}
        {layers.roads &&
          roads.map((rd) => {
            const midX = (rd.from.x + rd.to.x) / 2;
            const midY = (rd.from.y + rd.to.y) / 2;
            const stroke =
              rd.status === 'Closed'
                ? '#dc2626'
                : rd.status === 'Caution'
                  ? '#d97706'
                  : '#64748b';
            const width = rd.status === 'Closed' ? 4 : 3.5;

            return (
              <g
                key={rd.id}
                data-map-interactive="true"
                style={{ cursor: 'pointer' }}
                onClick={() => setSelected({ kind: 'road', data: rd })}
              >
                <line
                  x1={rd.from.x}
                  y1={rd.from.y}
                  x2={rd.to.x}
                  y2={rd.to.y}
                  stroke={stroke}
                  strokeWidth={width}
                  strokeDasharray={rd.status === 'Open' ? undefined : '7 5'}
                  strokeLinecap="round"
                />
                {rd.status === 'Closed' && (
                  <g
                    transform={`translate(${
                      rd.id === 'RD-07'
                        ? midX + 36
                        : rd.id === 'RD-06'
                          ? midX - 24
                          : midX
                    }, ${rd.id === 'RD-07' ? midY - 30 : midY - 24})`}
                  >
                    <circle r="9" fill="#991b1b" stroke="#ffffff" strokeWidth="1.5" />
                    <path d="M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5" stroke="#ffffff" strokeWidth="2" />
                    <rect
                      x="-68"
                      y="-24"
                      width="136"
                      height="14"
                      rx="3"
                      fill="#ffffff"
                      fillOpacity="0.94"
                      stroke="#fecaca"
                    />
                    <text
                      y="-14"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#991b1b"
                    >
                      CLOSED: {rd.name}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

        {/* Active Simulated Routes */}
        {layers.routes &&
          filteredDeliveries.map((del) => {
            const points = del.stops.map((s) => `${s.position.x},${s.position.y}`).join(' ');
            const routeColor =
              del.routeRisk === 'Blocked'
                ? '#dc2626'
                : del.routeRisk === 'Caution'
                  ? '#d97706'
                  : '#0f766e';
            const lastStop = del.stops[del.stops.length - 1];

            return (
              <g
                key={del.id}
                data-map-interactive="true"
                style={{ cursor: 'pointer' }}
                onClick={() => setSelected({ kind: 'delivery', data: del })}
              >
                <polyline
                  points={points}
                  fill="none"
                  stroke={routeColor}
                  strokeWidth="3"
                  strokeDasharray="8 5"
                  opacity="0.88"
                />
                {del.stops.map((stp, idx) => (
                  <circle
                    key={stp.id}
                    cx={stp.position.x}
                    cy={stp.position.y}
                    r={idx === 0 || idx === del.stops.length - 1 ? 4 : 3.5}
                    fill={routeColor}
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                ))}
                {lastStop && del.etaMinutesEstimate !== null && (
                  <g transform={`translate(${lastStop.position.x}, ${lastStop.position.y + 24})`}>
                    <rect
                      x="-46"
                      y="-9"
                      width="92"
                      height="17"
                      rx="3"
                      fill="#0f172a"
                      fillOpacity="0.86"
                    />
                    <text
                      y="3"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill="#ffffff"
                    >
                      {del.id} ~{del.etaMinutesEstimate}m est.
                    </text>
                  </g>
                )}
              </g>
            );
          })}

        {/* Depots & Destinations */}
        {locations.map((loc) => {
          if (loc.kind === 'depot' && !layers.depots) return null;
          if (loc.kind === 'destination' && !layers.destinations) return null;

          const isDepot = loc.kind === 'depot';
          return (
            <g
              key={loc.id}
              data-map-interactive="true"
              style={{ cursor: 'pointer' }}
              transform={`translate(${loc.position.x}, ${loc.position.y})`}
              onClick={() => setSelected({ kind: 'location', data: loc })}
            >
              {isDepot ? (
                <>
                  <rect
                    x="-11"
                    y="-11"
                    width="22"
                    height="22"
                    rx="4"
                    fill="#0f172a"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    y="4"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#ffffff"
                  >
                    D
                  </text>
                </>
              ) : (
                <>
                  <circle
                    r="11"
                    fill="#1e40af"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <circle r="4" fill="#ffffff" />
                </>
              )}
              {(() => {
                const labelCenterX = isDepot ? -14 : 0;
                const labelW = Math.max(124, Math.round(loc.name.length * 6.3) + 18);
                return (
                  <>
                    <rect
                      x={labelCenterX - labelW / 2}
                      y={isDepot ? -33 : -29}
                      width={labelW}
                      height="17"
                      rx="4"
                      fill="#ffffff"
                      fillOpacity="0.96"
                      stroke="#cbd5e1"
                    />
                    <text
                      x={labelCenterX}
                      y={isDepot ? -21.5 : -17.5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#0f172a"
                    >
                      {loc.name}
                    </text>
                  </>
                );
              })()}
            </g>
          );
        })}

        {/* Suppliers */}
        {layers.suppliers &&
          suppliers.map((sup) => {
            const fill =
              sup.operatingStatus === 'Closed'
                ? '#991b1b'
                : sup.operatingStatus === 'Limited'
                  ? '#b45309'
                  : '#0f766e';

            return (
              <g
                key={sup.id}
                data-map-interactive="true"
                style={{ cursor: 'pointer' }}
                transform={`translate(${sup.position.x}, ${sup.position.y})`}
                onClick={() => setSelected({ kind: 'supplier', data: sup })}
              >
                <polygon
                  points="0,-12 12,0 0,12 -12,0"
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#ffffff">
                  S
                </text>
                {(() => {
                  const supLabel = `${sup.name} (${sup.operatingStatus})`;
                  const supW = Math.max(136, Math.round(supLabel.length * 5.8) + 18);
                  return (
                    <>
                      <rect
                        x={-supW / 2}
                        y="14"
                        width={supW}
                        height="17"
                        rx="4"
                        fill="#ffffff"
                        fillOpacity="0.96"
                        stroke="#cbd5e1"
                      />
                      <text
                        y="25.5"
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="700"
                        fill={fill}
                      >
                        {supLabel}
                      </text>
                    </>
                  );
                })()}
              </g>
            );
          })}

        {/* Vehicles */}
        {layers.vehicles &&
          filteredVehicles.map((veh) => {
            const bg =
              veh.status === 'In Transit'
                ? '#0284c7'
                : veh.status === 'Available'
                  ? '#15803d'
                  : veh.status === 'Loading'
                    ? '#b45309'
                    : '#64748b';
            const isStalePing = veh.lastPingMinutesAgo > 15;

            return (
              <g
                key={veh.id}
                data-map-interactive="true"
                style={{ cursor: 'pointer' }}
                transform={`translate(${veh.position.x}, ${veh.position.y})`}
                onClick={() => setSelected({ kind: 'vehicle', data: veh })}
              >
                <rect
                  x="-30"
                  y="-11"
                  width="60"
                  height="22"
                  rx="11"
                  fill={bg}
                  stroke={isStalePing ? '#fbbf24' : '#ffffff'}
                  strokeWidth="2"
                />
                <text
                  y="3.5"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {veh.id}
                </text>
              </g>
            );
          })}

        {/* Top-Layer Hazard Text Pills (routes pass cleanly underneath) */}
        {layers.hazards &&
          hazards.map((hz) => {
            const isCrit = hz.severity === 'critical';
            const stroke = isCrit ? '#b91c1c' : '#b45309';
            const labelPos =
              hz.id === 'HZ-01'
                ? { x: hz.center.x - 62, y: hz.center.y + 34 }
                : hz.id === 'HZ-02'
                  ? { x: hz.center.x + 28, y: hz.center.y + 34 }
                  : hz.id.startsWith('HZ-CRISIS-')
                    ? { x: hz.center.x + 12, y: hz.center.y + 34 }
                    : hz.center;

            const labelText = `${hz.id}: ${hz.hazardType}`;
            const boxW = Math.max(132, Math.round(labelText.length * 6.5) + 16);

            return (
              <g
                key={`${hz.id}-label`}
                data-map-interactive="true"
                style={{ cursor: 'pointer' }}
                onClick={() => setSelected({ kind: 'hazard', data: hz })}
              >
                <rect
                  x={labelPos.x - boxW / 2}
                  y={labelPos.y - 12}
                  width={boxW}
                  height="24"
                  rx="5"
                  fill="#ffffff"
                  fillOpacity="0.98"
                  stroke={stroke}
                  strokeWidth="1.25"
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y + 4}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={stroke}
                >
                  {labelText}
                </text>
              </g>
            );
          })}
      </svg>

      <div className="map-legend">
        <span className="legend-item">
          <span style={{ width: 12, height: 12, background: 'rgba(220,38,38,0.28)', border: '1.5px dashed #b91c1c', display: 'inline-block' }} />
          Flood / Danger Area
        </span>
        <span className="legend-item">
          <span style={{ width: 14, height: 3, background: '#dc2626', display: 'inline-block' }} />
          Closed Road
        </span>
        <span className="legend-item">
          <span style={{ width: 11, height: 11, background: '#0f172a', borderRadius: 2, display: 'inline-block' }} />
          Supply Hub (D)
        </span>
        <span className="legend-item">
          <span style={{ width: 10, height: 10, background: '#0f766e', transform: 'rotate(45deg)', display: 'inline-block' }} />
          Warehouse (S)
        </span>
        <span className="legend-item">
          <span style={{ width: 11, height: 11, background: '#1e40af', borderRadius: '50%', display: 'inline-block' }} />
          Drop-off Place
        </span>
        <span className="legend-item">
          <span style={{ width: 18, height: 10, background: '#0284c7', borderRadius: 5, display: 'inline-block' }} />
          Truck
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-muted)' }}>
          Click anything on the map for details
        </span>
      </div>

      {/* Contextual Map Inspector Drawer */}
      <DetailDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          selected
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
            : ''
        }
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
              <div><strong>Last Updated:</strong> {selected.data.updatedMinutesAgo}m ago</div>
              {selected.data.waterLevelDeltaM !== undefined && (
                <div><strong>Water Level:</strong> +{selected.data.waterLevelDeltaM} m above normal</div>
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
              <div><strong>Segment ID:</strong> {selected.data.id}</div>
              <div><strong>Updated:</strong> {selected.data.updatedMinutesAgo}m ago</div>
              {selected.data.closureReason && (
                <div><strong>Advisory:</strong> {selected.data.closureReason}</div>
              )}
            </div>
            {selected.data.status !== 'Open' && onNavigateToView && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setSelected(null);
                    onNavigateToView('agents');
                  }}
                >
                  Ask AI for Safe Detour
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSelected(null);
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
              <div><strong>Sector:</strong> {selected.data.sector}</div>
              {selected.data.populationServed && (
                <div><strong>Population Served:</strong> {selected.data.populationServed.toLocaleString()}</div>
              )}
              <div><strong>Operational Note:</strong> {selected.data.statusNote}</div>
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
                            setSelected(null);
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
              <div><strong>Location:</strong> {selected.data.locationName}</div>
              <div><strong>Last Confirmation:</strong> {selected.data.lastConfirmationMinutesAgo}m ago</div>
              <div><strong>Note:</strong> {selected.data.contactNote}</div>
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
                  setSelected(null);
                  onNavigateToView('supplies', id);
                }}
              >
                Open in Supplies &amp; Create Order
              </button>
            )}
          </>
        )}

        {selected?.kind === 'vehicle' && (() => {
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
                <div><strong>Type:</strong> {veh.vehicleType}</div>
                <div><strong>Crew:</strong> {veh.crewLabel}</div>
                <div className="tabular">
                  <strong>Load / Capacity:</strong> {veh.currentLoadKg.toLocaleString()} /{' '}
                  {veh.maxCapacityKg.toLocaleString()} kg
                </div>
                <div><strong>Location:</strong> {veh.locationLabel}</div>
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
                      setSelected(null);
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
                      setSelected(null);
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
                      setSelected(null);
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
                    setSelected(null);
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
                    setSelected(null);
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
    </div>
  );
};
