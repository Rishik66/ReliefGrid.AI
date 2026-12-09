import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Download,
  HardDrive,
  Lock,
  Map as MapIcon,
  Search,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  DataFeed,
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
import { EmptyPanel, StatusBadge, toneForFeedStatus } from '../components/StatusBadge';
import { isFeedStale } from '../engine/coordinationEngine';
import {
  deleteOfflineMap,
  getBrowserStorageEstimate,
  listOfflineMaps,
  saveOfflineMap,
  updateOfflineMapMarkers,
} from '../services/offlineMapStorage';
import {
  buildSyntheticOfflineCityPack,
  downloadCityMapFromOSM,
  searchCityOnNominatim,
} from '../services/cityMapDownloader';

interface LiveMapViewProps {
  incident: Incident;
  lastSyncLabel: string;
  feeds: DataFeed[];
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
  feeds,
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
  const [simulateOffline, setSimulateOffline] = useState(false);

  const [savedMaps, setSavedMaps] = useState<OfflineCityMap[]>([]);
  const [activeOfflineMapId, setActiveOfflineMapId] = useState<string | null>(null);
  const [storageUsageBytes, setStorageUsageBytes] = useState<number | null>(null);

  const [cityQuery, setCityQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CitySearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [downloadingCityId, setDownloadingCityId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<string>('');
  const [offlineError, setOfflineError] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const isOfflineEffective = !browserOnline || simulateOffline;

  const refreshSavedMaps = async (preferredId?: string) => {
    try {
      const maps = await listOfflineMaps();
      setSavedMaps(maps);
      if (preferredId) {
        setActiveOfflineMapId(preferredId);
      } else if (maps.length > 0 && !maps.some((m) => m.id === activeOfflineMapId)) {
        setActiveOfflineMapId(maps[0].id);
      }
      const est = await getBrowserStorageEstimate();
      if (est) setStorageUsageBytes(est.usageBytes);
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'Unable to read private IndexedDB storage.',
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
    if (isOfflineEffective) {
      setOfflineError(
        'You are currently offline. Reconnect to search and download a new city map, or open one of your already saved local maps below.',
      );
      return;
    }
    if (!cityQuery.trim()) return;
    setSearching(true);
    try {
      const results = await searchCityOnNominatim(cityQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setOfflineError(`No city matches found for "${cityQuery}". Try adding state or country.`);
      }
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'City lookup failed. Check network connection.',
      );
    } finally {
      setSearching(false);
    }
  };

  const handleDownloadCity = async (city: CitySearchResult) => {
    setOfflineError(null);
    setOfflineNotice(null);
    setDownloadingCityId(city.placeId);
    setDownloadProgress('Preparing bounding box...');
    try {
      const offlineMap = await downloadCityMapFromOSM(city, (msg) =>
        setDownloadProgress(msg),
      );
      await saveOfflineMap(offlineMap);
      await refreshSavedMaps(offlineMap.id);
      setSearchResults([]);
      setCityQuery('');
      setOfflineNotice(
        `Saved "${offlineMap.cityName}" privately to this browser (${Math.round(
          offlineMap.sizeBytes / 1024,
        )} KB, ${offlineMap.roads.length} roads, ${offlineMap.facilities.length} emergency hubs).`,
      );
    } catch (err) {
      setOfflineError(
        err instanceof Error
          ? err.message
          : 'Failed to download city map from OpenStreetMap.',
      );
    } finally {
      setDownloadingCityId(null);
      setDownloadProgress('');
    }
  };

  const handleSaveDemoOfflinePack = async () => {
    setOfflineError(null);
    const pack = buildSyntheticOfflineCityPack(cityQuery.trim() || 'Riverbend Demo City');
    await saveOfflineMap(pack);
    await refreshSavedMaps(pack.id);
    setOfflineNotice(
      `Saved synthetic offline test pack "${pack.cityName}" privately on this device.`,
    );
  };

  const handleDeleteMap = async (id: string, name: string) => {
    await deleteOfflineMap(id);
    const remaining = savedMaps.filter((m) => m.id !== id);
    setSavedMaps(remaining);
    if (activeOfflineMapId === id) {
      setActiveOfflineMapId(remaining[0]?.id ?? null);
    }
    setOfflineNotice(`Deleted local offline map "${name}" from this browser.`);
  };

  const handleExportMapJson = (map: OfflineCityMap) => {
    const blob = new Blob([JSON.stringify(map, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${map.cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.reliefmap.json`;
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
      if (!parsed?.id || !Array.isArray(parsed.roads) || !parsed.bbox) {
        throw new Error('Invalid .reliefmap.json file.');
      }
      const imported: OfflineCityMap = {
        ...parsed,
        isPrivateLocal: true,
        downloadedAtIso: parsed.downloadedAtIso || new Date().toISOString(),
      };
      await saveOfflineMap(imported);
      await refreshSavedMaps(imported.id);
      setOfflineNotice(`Imported "${imported.cityName}" into your private local vault.`);
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'Could not import offline map file.',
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
  const closedRoads = roads.filter((r) => r.status === 'Closed');
  const cautionRoads = roads.filter((r) => r.status === 'Caution');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Map Mode Switcher Bar */}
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
              <MapIcon size={14} /> Incident Command Schematic
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mapMode === 'offline' ? 'btn-primary' : ''}`}
              onClick={() => setMapMode('offline')}
            >
              <Download size={14} /> Offline City Map Vault ({savedMaps.length})
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge
              label={isOfflineEffective ? 'Network: Offline' : 'Network: Online'}
              tone={isOfflineEffective ? 'warn' : 'safe'}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSimulateOffline((s) => !s)}
              title="Preview how downloaded maps behave when internet drops during a disaster"
            >
              {simulateOffline ? <Wifi size={13} /> : <WifiOff size={13} />}
              {simulateOffline ? 'Exit Offline Test' : 'Test Offline Mode'}
            </button>
          </div>
        </div>
      </div>

      {mapMode === 'schematic' ? (
        <>
          <div className="banner banner-info">
            <div>
              <strong>Simulated Schematic Map:</strong> Routes, vehicle coordinates, and ETAs shown below are synthetic demonstration estimates generated by local graph rules. They are <strong>not</strong> live GPS telemetry or guaranteed safe passage. Need your real city map offline during a disaster? Switch to{' '}
              <button
                type="button"
                onClick={() => setMapMode('offline')}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--accent)',
                  fontWeight: 700,
                  textDecoration: 'underline',
                }}
              >
                Offline City Map Vault
              </button>
              .
            </div>
            <span
              className="tabular"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}
            >
              <Clock size={14} /> Conditions: {lastSyncLabel}
            </span>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Interactive Corridor &amp; Fleet Schematic</h2>
                <div className="card-subtitle">
                  Scroll or use +/- to zoom, drag to pan, toggle layers, and click any marker for capacity &amp; orders
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {feeds
                  .filter(
                    (f) => f.kind === 'mapping' || f.kind === 'weather' || f.kind === 'vehicle',
                  )
                  .map((f) => {
                    const stale = isFeedStale(f);
                    return (
                      <StatusBadge
                        key={f.id}
                        label={`${f.name}: ${f.lastUpdatedMinutesAgo}m`}
                        tone={toneForFeedStatus(f.status, stale)}
                      />
                    );
                  })}
              </div>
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

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <AlertTriangle size={15} color="var(--danger-fg)" />
                  Active Road Closures &amp; Cautions ({closedRoads.length + cautionRoads.length})
                </h3>
              </div>
              <div className="card-body">
                <div className="stack-list">
                  {[...closedRoads, ...cautionRoads].map((rd) => (
                    <div
                      key={rd.id}
                      className={`list-item-card ${rd.status === 'Closed' ? 'urgent' : 'warn'}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>
                          {rd.name} ({rd.id})
                        </strong>
                        <StatusBadge
                          label={rd.status}
                          tone={rd.status === 'Closed' ? 'danger' : 'warn'}
                        />
                      </div>
                      <div style={{ fontSize: 13 }}>{rd.closureReason}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Updated {rd.updatedMinutesAgo}m ago
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Active Route Warnings &amp; ETAs</h3>
              </div>
              <div className="card-body">
                <div className="stack-list">
                  {deliveries.map((del) => (
                    <div
                      key={del.id}
                      className={`list-item-card ${
                        del.routeRisk === 'Blocked'
                          ? 'urgent'
                          : del.routeRisk === 'Caution'
                            ? 'warn'
                            : ''
                      }`}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <strong>
                          {del.id}: {del.destinationName}
                        </strong>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <StatusBadge
                            label={del.routeRisk}
                            tone={
                              del.routeRisk === 'Blocked'
                                ? 'danger'
                                : del.routeRisk === 'Caution'
                                  ? 'warn'
                                  : 'safe'
                            }
                          />
                          <span className="badge neutral tabular">
                            {del.etaMinutesEstimate !== null
                              ? `~${del.etaMinutesEstimate}m est.`
                              : 'No ETA'}
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {del.routeWarnings[0]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Private Offline City Map Vault */}
          <div className="banner banner-info">
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Private Local Storage Only:</strong> City maps downloaded here are stored exclusively inside <strong>your browser&apos;s IndexedDB</strong> on this device. They are <strong>never uploaded to Supabase or visible to any other visitor</strong>, and stay saved after you close or leave the site so you can reopen them during an internet outage.
              </div>
            </div>
            {storageUsageBytes !== null && (
              <span className="badge neutral tabular">
                <HardDrive size={12} /> {Math.round(storageUsageBytes / 1024)} KB used
              </span>
            )}
          </div>

          {offlineError && (
            <div className="banner banner-danger" role="alert">
              <span>{offlineError}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setOfflineError(null)}
              >
                Dismiss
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
                Dismiss
              </button>
            </div>
          )}

          {/* City Download & Saved Vault Grid */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <Download size={16} />
                    Download City Map (While Internet Is Available)
                  </h2>
                  <div className="card-subtitle">
                    Fetches roads, rivers, hospitals, clinics &amp; shelters from OpenStreetMap for offline use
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
                      placeholder="Enter your city (e.g. Chennai, Houston, Manila)..."
                      aria-label="City name to download for offline use"
                      value={cityQuery}
                      onChange={(e) => setCityQuery(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={searching || isOfflineEffective || !cityQuery.trim()}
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
                      Select matching city to download privately:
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
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} /> Import `.reliefmap.json`
                    <input
                      type="file"
                      accept=".json,.reliefmap.json"
                      style={{ display: 'none' }}
                      onChange={(e) => void handleImportMapJson(e)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void handleSaveDemoOfflinePack()}
                  >
                    Save Synthetic Offline Test Pack
                  </button>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <Lock size={16} />
                    My Privately Saved Offline Maps ({savedMaps.length})
                  </h2>
                  <div className="card-subtitle">
                    Persisted in this browser only — survives restarts &amp; network outages
                  </div>
                </div>
              </div>
              <div className="card-body">
                {savedMaps.length === 0 ? (
                  <EmptyPanel
                    title="No offline city maps downloaded yet"
                    description="Search for your city on the left while online and click Download so it remains available during a disaster."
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
                                Private Local
                              </span>
                            </div>
                            <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {Math.round(m.sizeBytes / 1024)} KB
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {m.tiles?.length ? `${m.tiles.length} cached tiles · ` : ''}
                            {m.roads.length} roads · {m.waterways.length} waterways ·{' '}
                            {m.facilities.length} emergency hubs · {m.localMarkers.length} pins
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {m.sourceLabel} · Saved {new Date(m.downloadedAtIso).toLocaleString()}
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                            <button
                              type="button"
                              className={`btn btn-sm ${isActive ? 'btn-primary' : ''}`}
                              onClick={() => setActiveOfflineMapId(m.id)}
                            >
                              {isActive ? 'Viewing Map' : 'Open Offline Map'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => handleExportMapJson(m)}
                            >
                              Export File
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => void handleDeleteMap(m.id, m.cityName)}
                            >
                              <Trash2 size={12} /> Delete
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

          {/* Active Offline City Map Viewer */}
          {activeOfflineMap && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    Offline City Map: {activeOfflineMap.cityName}
                  </h2>
                  <div className="card-subtitle">
                    Works with zero internet · Click roads/facilities to inspect or drop private flood/roadblock pins
                  </div>
                </div>
              </div>
              <div className="card-body" style={{ padding: 12 }}>
                <OfflineCityMapCanvas
                  cityMap={activeOfflineMap}
                  isOfflineOrSimulated={isOfflineEffective}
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
