import React from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import type {
  DeliveryMission,
  HazardZone,
  Incident,
  InventoryItem,
  MapLocationNode,
  NavSection,
  ReliefOrder,
  RoadSegment,
  Supplier,
  Vehicle,
} from '../types/reliefgrid';
import { SchematicMap } from '../components/SchematicMap';
import { StatusBadge } from '../components/StatusBadge';

interface LiveMapViewProps {
  incident: Incident;
  lastSyncLabel: string;
  hazards: HazardZone[];
  roads: RoadSegment[];
  locations: MapLocationNode[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  deliveries: DeliveryMission[];
  orders: ReliefOrder[];
  onNavigate: (view: NavSection, recordId?: string) => void;
}

export const LiveMapView: React.FC<LiveMapViewProps> = ({
  incident,
  lastSyncLabel,
  hazards,
  roads,
  locations,
  suppliers,
  inventory,
  vehicles,
  deliveries,
  orders,
  onNavigate,
}) => {
  const closedRoads = roads.filter((r) => r.status === 'Closed' || r.status === 'Caution');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Area Map</h2>
            <div className="card-subtitle">
              Drag to move, scroll or click + / - to zoom, and click any truck, road, or warehouse for details.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate('offline-maps')}
          >
            <Download size={13} /> Go to Offline Maps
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
            height={520}
            showFullControls
            onNavigateToView={(v, id) => onNavigate(v, id)}
          />
        </div>
      </div>

      {closedRoads.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <AlertTriangle size={15} color="var(--danger-fg)" />
              Road Warnings ({closedRoads.length})
            </h3>
          </div>
          <div className="card-body">
            <div className="grid-2">
              {closedRoads.map((rd) => (
                <div
                  key={rd.id}
                  className={`list-item-card ${rd.status === 'Closed' ? 'urgent' : 'warn'}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong>{rd.name}</strong>
                    <StatusBadge
                      label={rd.status}
                      tone={rd.status === 'Closed' ? 'danger' : 'warn'}
                    />
                  </div>
                  <div style={{ fontSize: 13 }}>{rd.closureReason}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
