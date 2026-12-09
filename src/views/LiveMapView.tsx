import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Lock,
  Map as MapIcon,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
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
import type {
  CitySearchResult,
  OfflineCityMap,
  OfflineLocalMarker,
} from '../types/offlineMap';
import { SchematicMap } from '../components/SchematicMap';
import { OfflineCityMapCanvas } from '../components/OfflineCityMapCanvas';
import { EmptyPanel, StatusBadge } from '../components/StatusBadge';
import {
  deleteOfflineMap,
  listOfflineMaps,
  saveOfflineMap,
  updateOfflineMapMarkers,
} from '../services/offlineMapStorage';
import {
  downloadCityMapFromOSM,
  searchCityOnNominatim,
} from '../services/cityMapDownloader';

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
  const [mapMode, setMapMode] = useState<'schematic' | 'offline'>('schematic');
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [savedMaps, setSavedMaps] = useState<OfflineCityMap[]>([]);
  const [activeOfflineMapId, setActiveOfflineMapId] = useState<string | null>(null);

  const [cityQuery, setCityQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CitySearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [downloadingCityId, setDownloadingCityId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<string>('');
  const [offlineError, setOfflineError] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const refreshSavedMaps = async (preferredId?: string) => {
    try {
      const maps = await listOfflineMaps();
      setSavedMaps(maps);
      if (preferredId) {
        setActiveOfflineMapId(preferredId);
      } else if (maps.length > 0 && !maps.some((m) => m.id === activeOfflineMapId)) {
        setActiveOfflineMapId(maps[0].id);
      }
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'Unable to open saved maps on this device.',
      );
    }
  };

  useEffect(() => {
    void refreshSavedMaps();
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfflineError(null);
    setOfflineNotice(null);
    if (!browserOnline) {
      setOfflineError(
        'You are offline right now. Connect to the internet to download a new city map, or open one of your saved maps below.',
      );
      return;
    }
    if (!cityQuery.trim()) return;
    setSearching(true);
    try {
      const results = await searchCityOnNominatim(cityQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setOfflineError(`Could not find "${cityQuery}". Try adding the state or country name.`);
      }
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'Could not search for that city right now.',
      );
    } finally {
      setSearching(false);
    }
  };

  const handleDownloadCity = async (city: CitySearchResult) => {
    setOfflineError(null);
    setOfflineNotice(null);
    setDownloadingCityId(city.placeId);
    setDownloadProgress('Starting map download...');
    try {
      const offlineMap = await downloadCityMapFromOSM(city, (msg) =>
        setDownloadProgress(msg),
      );
      await saveOfflineMap(offlineMap);
      await refreshSavedMaps(offlineMap.id);
      setSearchResults([]);
      setCityQuery('');
      setOfflineNotice(
        `Saved "${offlineMap.cityName}" on this device (${Math.round(
          offlineMap.sizeBytes / 1024,
        )} KB). Only you can see it, and it stays saved if you lose internet or close the website.`,
      );
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'Could not download the city map.',
      );
    } finally {
      setDownloadingCityId(null);
      setDownloadProgress('');
    }
  };

  const handleDeleteMap = async (id: string, name: string) => {
    await deleteOfflineMap(id);
    const remaining = savedMaps.filter((m) => m.id !== id);
    setSavedMaps(remaining);
    if (activeOfflineMapId === id) {
      setActiveOfflineMapId(remaining[0]?.id ?? null);
    }
    setOfflineNotice(`Removed "${name}" from this device.`);
  };

  const handleExportMapJson = (map: OfflineCityMap) => {
    const blob = new Blob([JSON.stringify(map, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${map.cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-map.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportMapJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOfflineError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as OfflineCityMap;
      if (!parsed?.id || !parsed.bbox) {
        throw new Error('That file is not a valid saved city map.');
      }
      const imported: OfflineCityMap = {
        ...parsed,
        isPrivateLocal: true,
        downloadedAtIso: parsed.downloadedAtIso || new Date().toISOString(),
      };
      await saveOfflineMap(imported);
      await refreshSavedMaps(imported.id);
      setOfflineNotice(`Loaded "${imported.cityName}" into your saved maps.`);
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'Could not load that map file.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleUpdateMarkers = async (
    mapId: string,
    markers: OfflineLocalMarker[],
  ) => {
    const updated = await updateOfflineMapMarkers(mapId, markers);
    if (updated) {
      setSavedMaps((prev) => prev.map((m) => (m.id === mapId ? updated : m)));
    }
  };

  const activeOfflineMap = savedMaps.find((m) => m.id === activeOfflineMapId) ?? null;
  const closedRoads = roads.filter((r) => r.status === 'Closed' || r.status === 'Caution');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Simple 2-Tab Switcher */}
      <div className="card">
        <div
          className="card-body"
          style={{
            padding: '10px 14px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${mapMode === 'schematic' ? 'btn-primary' : ''}`}
              onClick={() => setMapMode('schematic')}
            >
              <MapIcon size={14} /> Area Map
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mapMode === 'offline' ? 'btn-primary' : ''}`}
              onClick={() => setMapMode('offline')}
            >
              <Download size={14} /> Offline City Maps ({savedMaps.length})
            </button>
          </div>

          <StatusBadge
            label={browserOnline ? 'Internet Connected' : 'Offline Mode'}
            tone={browserOnline ? 'safe' : 'warn'}
          />
        </div>
      </div>

      {mapMode === 'schematic' ? (
        <>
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
                className="btn btn-sm"
                onClick={() => setMapMode('offline')}
              >
                <Download size={13} /> Download City Map Offline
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
                height={500}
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
        </>
      ) : (
        <>
          <div className="banner banner-info">
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Private to You:</strong> City maps you download are saved only on your own phone or computer. Other people using this website cannot see them, and your maps stay saved even after you close this page or lose internet.
              </div>
            </div>
          </div>

          {offlineError && (
            <div className="banner banner-danger" role="alert">
              <span>{offlineError}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setOfflineError(null)}
              >
                Close
              </button>
            </div>
          )}

          {offlineNotice && (
            <div className="banner banner-info" role="status">
              <span>{offlineNotice}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setOfflineNotice(null)}
              >
                Close
              </button>
            </div>
          )}

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <Download size={16} />
                    Download Your City Map
                  </h2>
                  <div className="card-subtitle">
                    Save your city now while you have internet so you can use it during an emergency
                  </div>
                </div>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <form onSubmit={handleSearchCity} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                    <Search
                      size={14}
                      style={{ position: 'absolute', left: 9, top: 10, color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      className="input"
                      style={{ width: '100%', paddingLeft: 28 }}
                      placeholder="Type your city (e.g. Chennai, Houston, London)..."
                      aria-label="City name to download"
                      value={cityQuery}
                      onChange={(e) => setCityQuery(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={searching || !browserOnline || !cityQuery.trim()}
                  >
                    {searching ? 'Searching...' : 'Find City'}
                  </button>
                </form>

                {downloadProgress && (
                  <div className="banner banner-info">{downloadProgress}</div>
                )}

                {searchResults.length > 0 && (
                  <div className="stack-list">
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                      Pick your city to save it offline:
                    </div>
                    {searchResults.map((city) => (
                      <div
                        key={city.placeId}
                        className="list-item-card"
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700 }}>{city.cityName}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {city.displayName}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-safe btn-sm"
                          disabled={Boolean(downloadingCityId)}
                          onClick={() => void handleDownloadCity(city)}
                        >
                          <Download size={13} />
                          {downloadingCityId === city.placeId ? 'Saving...' : 'Download'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    paddingTop: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} /> Load Saved Map File
                    <input
                      type="file"
                      accept=".json"
                      style={{ display: 'none' }}
                      onChange={(e) => void handleImportMapJson(e)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <Lock size={16} />
                    My Saved City Maps ({savedMaps.length})
                  </h2>
                  <div className="card-subtitle">
                    Saved privately on this device
                  </div>
                </div>
              </div>
              <div className="card-body">
                {savedMaps.length === 0 ? (
                  <EmptyPanel
                    title="No city maps saved yet"
                    description="Search for your city on the left and click Download to keep a private copy for emergencies."
                  />
                ) : (
                  <div className="stack-list">
                    {savedMaps.map((m) => {
                      const isActive = m.id === activeOfflineMap?.id;
                      return (
                        <div
                          key={m.id}
                          className="list-item-card"
                          style={
                            isActive
                              ? { borderColor: 'var(--accent)', background: 'var(--info-bg)' }
                              : undefined
                          }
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
                            <div>
                              <strong>{m.cityName}</strong>{' '}
                              <span className="badge safe" style={{ marginLeft: 4 }}>
                                Private
                              </span>
                            </div>
                            <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {Math.round(m.sizeBytes / 1024)} KB
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            Saved {new Date(m.downloadedAtIso).toLocaleDateString()} ·{' '}
                            {m.localMarkers.length} custom pins
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                            <button
                              type="button"
                              className={`btn btn-sm ${isActive ? 'btn-primary' : ''}`}
                              onClick={() => setActiveOfflineMapId(m.id)}
                            >
                              {isActive ? 'Open Now' : 'Open Map'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => handleExportMapJson(m)}
                            >
                              Save File
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => void handleDeleteMap(m.id, m.cityName)}
                            >
                              <Trash2 size={12} /> Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {activeOfflineMap && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    {activeOfflineMap.cityName} (Offline Map)
                  </h2>
                  <div className="card-subtitle">
                    Works with no internet · Use the buttons below to mark blocked roads or safe spots
                  </div>
                </div>
              </div>
              <div className="card-body" style={{ padding: 12 }}>
                <OfflineCityMapCanvas
                  cityMap={activeOfflineMap}
                  isOfflineOrSimulated={!browserOnline}
                  onUpdateLocalMarkers={handleUpdateMarkers}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
