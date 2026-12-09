import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, Map as MapIcon } from 'lucide-react';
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
import type { OfflineCityMap, OfflineLocalMarker } from '../types/offlineMap';
import {
  listOfflineMaps,
  updateOfflineMapMarkers,
} from '../services/offlineMapStorage';
import { OfflineCityMapCanvas } from '../components/OfflineCityMapCanvas';
import { SchematicMap } from '../components/SchematicMap';
import { EmptyPanel, StatusBadge } from '../components/StatusBadge';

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
  offlineMode?: boolean;
  onRerouteDelivery?: (deliveryId: string) => void;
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
  offlineMode = false,
  onRerouteDelivery,
  onNavigate,
}) => {
  const [mapMode, setMapMode] = useState<'schematic' | 'street'>('schematic');
  const [savedMaps, setSavedMaps] = useState<OfflineCityMap[]>([]);
  const closedRoads = roads.filter((r) => r.status === 'Closed' || r.status === 'Caution');

  useEffect(() => {
    void listOfflineMaps()
      .then(setSavedMaps)
      .catch(() => {});
  }, []);

  const handleUpdateMarkers = async (mapId: string, markers: OfflineLocalMarker[]) => {
    const updated = await updateOfflineMapMarkers(mapId, markers);
    if (updated) {
      setSavedMaps((prev) => prev.map((m) => (m.id === mapId ? updated : m)));
    }
  };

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
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="btn-group" role="group" aria-label="Map view mode" style={{ display: 'inline-flex', gap: 4 }}>
              <button
                type="button"
                className={`btn btn-sm ${mapMode === 'schematic' ? 'btn-primary' : ''}`}
                onClick={() => setMapMode('schematic')}
              >
                <MapIcon size={13} /> Schematic Map
              </button>
              <button
                type="button"
                className={`btn btn-sm ${mapMode === 'street' ? 'btn-primary' : ''}`}
                onClick={() => setMapMode('street')}
              >
                Real / Saved Street Map{savedMaps.length > 0 ? ` (${savedMaps.length})` : ''}
              </button>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onNavigate('offline-maps')}
            >
              <Download size={13} /> Offline Maps
            </button>
          </div>
        </div>
        <div className="card-body" style={{ padding: 12 }}>
          {mapMode === 'schematic' ? (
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
              onRerouteDelivery={onRerouteDelivery}
              onNavigateToView={(v, id) => onNavigate(v, id)}
            />
          ) : savedMaps.length > 0 ? (
            <OfflineCityMapCanvas
              cityMap={savedMaps[0]}
              isOfflineOrSimulated={
                offlineMode || (typeof navigator !== 'undefined' && !navigator.onLine)
              }
              onUpdateLocalMarkers={handleUpdateMarkers}
            />
          ) : (
            <EmptyPanel
              title="No street city map saved on this device yet"
              description="Open Offline Maps to download your city map privately onto this browser, then switch back anytime."
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('offline-maps')}
                >
                  <Download size={13} /> Open Offline Maps
                </button>
              }
            />
          )}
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
