import React, { useEffect, useState } from 'react';
import {
  Download,
  Lock,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CitySearchResult,
  OfflineCityMap,
  OfflineLocalMarker,
} from '../types/offlineMap';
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
import { validateCityQuery } from '../services/validators';

interface OfflineMapsViewProps {
  onCountChange?: (count: number) => void;
  offlineMode?: boolean;
  onToggleOfflineMode?: () => void;
  onLogAction?: (action: string, details: string, record?: string, toast?: string) => void;
}

export const OfflineMapsView: React.FC<OfflineMapsViewProps> = ({
  onCountChange,
  offlineMode = false,
  onToggleOfflineMode,
  onLogAction,
}) => {
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const effectiveOnline = browserOnline && !offlineMode;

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
      onCountChange?.(maps.length);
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
    let mounted = true;
    void listOfflineMaps()
      .then((maps) => {
        if (!mounted) return;
        setSavedMaps(maps);
        onCountChange?.(maps.length);
        if (maps.length > 0) {
          setActiveOfflineMapId((prev) =>
            prev && maps.some((m) => m.id === prev) ? prev : maps[0].id,
          );
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setOfflineError(
          err instanceof Error ? err.message : 'Unable to open saved maps on this device.',
        );
      });
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      mounted = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [onCountChange]);

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfflineError(null);
    setOfflineNotice(null);
    if (!effectiveOnline) {
      setOfflineError(
        'You are offline right now. Connect to the internet to download a new city map, or open one of your saved maps below.',
      );
      return;
    }
    const qCheck = validateCityQuery(cityQuery);
    if (!qCheck.ok) {
      setOfflineError(qCheck.error);
      return;
    }
    setSearching(true);
    try {
      const results = await searchCityOnNominatim(qCheck.value);
      setSearchResults(results);
      if (results.length === 0) {
        setOfflineError(`Could not find "${qCheck.value}". Try adding the state or country name.`);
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
      onLogAction?.(
        `Downloaded private offline map: ${offlineMap.cityName}`,
        `Saved ${Math.round(offlineMap.sizeBytes / 1024)} KB to browser IndexedDB.`,
        offlineMap.cityName,
        `Saved "${offlineMap.cityName}" privately on this device.`,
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
    onCountChange?.(remaining.length);
    if (activeOfflineMapId === id) {
      setActiveOfflineMapId(remaining[0]?.id ?? null);
    }
    setOfflineNotice(`Removed "${name}" from this device.`);
    onLogAction?.(`Removed offline map: ${name}`, 'Deleted local map cache.', name, `Removed "${name}" from this device.`);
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="banner banner-info">
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Private Offline Maps:</strong> Download your city map while you have internet. Only you can see maps saved on this phone or computer, and they stay saved even after you close the website or lose internet during a disaster.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <StatusBadge
            label={effectiveOnline ? 'Internet Connected' : 'Offline Mode — Local Cache Active'}
            tone={effectiveOnline ? 'safe' : 'warn'}
          />
          {onToggleOfflineMode && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onToggleOfflineMode}
            >
              {offlineMode ? 'Go Back Online' : 'Offline Mode Test'}
            </button>
          )}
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
                Search for your city and save a private copy for emergencies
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
              isOfflineOrSimulated={!effectiveOnline}
              onUpdateLocalMarkers={handleUpdateMarkers}
            />
          </div>
        </div>
      )}
    </div>
  );
};
