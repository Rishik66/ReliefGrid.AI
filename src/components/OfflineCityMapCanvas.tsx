import React, { useMemo, useRef, useState } from 'react';
import {
  Lock,
  MapPinPlus,
  Maximize2,
  Search,
  Trash2,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  OfflineCityMap,
  OfflineFacilityFeature,
  OfflineLocalMarker,
  OfflineRoadFeature,
} from '../types/offlineMap';
import { DetailDrawer } from './DetailDrawer';
import { StatusBadge } from './StatusBadge';

interface OfflineCityMapCanvasProps {
  cityMap: OfflineCityMap;
  isOfflineOrSimulated: boolean;
  onUpdateLocalMarkers: (mapId: string, markers: OfflineLocalMarker[]) => Promise<void>;
}

type SelectedOfflineItem =
  | { kind: 'facility'; data: OfflineFacilityFeature }
  | { kind: 'road'; data: OfflineRoadFeature }
  | { kind: 'marker'; data: OfflineLocalMarker };

export const OfflineCityMapCanvas: React.FC<OfflineCityMapCanvasProps> = ({
  cityMap,
  isOfflineOrSimulated,
  onUpdateLocalMarkers,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [layers, setLayers] = useState({
    tiles: true,
    majorRoads: true,
    localRoads: true,
    waterways: true,
    medical: true,
    shelters: true,
    markers: true,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [pinMode, setPinMode] = useState<OfflineLocalMarker['kind'] | null>(null);
  const [selected, setSelected] = useState<SelectedOfflineItem | null>(null);

  const fitAll = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const viewWidth = 1000 / zoom;
  const viewHeight = 600 / zoom;
  const viewX = (1000 - viewWidth) / 2 - pan.x;
  const viewY = (600 - viewHeight) / 2 - pan.y;

  const filteredFacilities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cityMap.facilities.filter((f) => {
      if (f.category === 'medical' && !layers.medical) return false;
      if (f.category !== 'medical' && !layers.shelters) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.amenityRaw.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cityMap.facilities, layers.medical, layers.shelters, searchQuery]);

  const highlightedRoadIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return new Set<string>();
    return new Set(
      cityMap.roads
        .filter((r) => r.name.toLowerCase().includes(q))
        .map((r) => r.id),
    );
  }, [cityMap.roads, searchQuery]);

  const handleSvgClick = async (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pinMode || !svgRef.current) return;
    if ((e.target as HTMLElement).closest('[data-map-interactive="true"]')) return;

    const rect = svgRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const mapX = Math.round((viewX + relX * viewWidth) * 10) / 10;
    const mapY = Math.round((viewY + relY * viewHeight) * 10) / 10;

    const labelMap: Record<OfflineLocalMarker['kind'], string> = {
      'road-blocked': 'Road Blocked / Impassable',
      'flood-hazard': 'Local Flood Zone',
      'need-supplies': 'Needs Relief Supplies',
      'safe-point': 'Safe Rally Point',
    };

    const newMarker: OfflineLocalMarker = {
      id: `pin-${Date.now()}`,
      kind: pinMode,
      label: labelMap[pinMode],
      note: 'Saved privately on this device for offline field coordination.',
      position: { x: mapX, y: mapY },
      createdAtIso: new Date().toISOString(),
    };

    setPinMode(null);
    await onUpdateLocalMarkers(cityMap.id, [...cityMap.localMarkers, newMarker]);
    setSelected({ kind: 'marker', data: newMarker });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pinMode) return;
    if ((e.target as HTMLElement).closest('[data-map-interactive="true"]')) return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !dragStart.current) return;
    const dx = (e.clientX - dragStart.current.x) / zoom;
    const dy = (e.clientY - dragStart.current.y) / zoom;
    setPan({
      x: Math.max(-400, Math.min(400, dragStart.current.panX + dx)),
      y: Math.max(-250, Math.min(250, dragStart.current.panY + dy)),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStart.current = null;
  };

  const markerColor = (kind: OfflineLocalMarker['kind']) => {
    if (kind === 'road-blocked' || kind === 'flood-hazard') return '#b91c1c';
    if (kind === 'need-supplies') return '#b45309';
    return '#0f766e';
  };

  return (
    <div className="map-container">
      <div className="map-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <span className="badge safe">
            <Lock size={12} />
            PRIVATE LOCAL MAP (THIS DEVICE ONLY)
          </span>
          {isOfflineOrSimulated && (
            <span className="badge warn">
              <WifiOff size={12} />
              OFFLINE MODE ACTIVE
            </span>
          )}
          <span style={{ fontSize: 12.5, fontWeight: 700 }}>{cityMap.cityName}</span>
          <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {cityMap.tiles?.length ? `${cityMap.tiles.length} cached tiles` : `${cityMap.roads.length} roads`} ·{' '}
            {cityMap.facilities.length} hubs · {cityMap.sourceLabel}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 8, top: 8, color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              className="input input-sm"
              style={{ paddingLeft: 26, width: 170 }}
              placeholder="Search street or hospital..."
              aria-label="Search offline city map"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.min(3.5, +(z + 0.35).toFixed(2)))}
            aria-label="Zoom in offline map"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.35).toFixed(2)))}
            aria-label="Zoom out offline map"
          >
            <ZoomOut size={14} />
          </button>
          <button type="button" className="btn btn-sm" onClick={fitAll}>
            <Maximize2 size={13} /> Fit All
          </button>
        </div>
      </div>

      {/* Layers & Offline Disaster Annotation Toolbar */}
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
          fontSize: 12.5,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          {(
            [
              ...(cityMap.tiles?.length ? [['tiles', 'Street Tiles'] as const] : []),
              ['majorRoads', 'Major Roads'],
              ['localRoads', 'Streets'],
              ['waterways', 'Waterways'],
              ['medical', 'Hospitals/Clinics'],
              ['shelters', 'Shelters & Civic'],
              ['markers', `My Pins (${cityMap.localMarkers.length})`],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
            >
              <input
                type="checkbox"
                checked={layers[key]}
                onChange={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-sm ${pinMode === 'road-blocked' ? 'btn-danger-outline' : ''}`}
            onClick={() =>
              setPinMode((p) => (p === 'road-blocked' ? null : 'road-blocked'))
            }
          >
            <MapPinPlus size={13} />
            {pinMode === 'road-blocked' ? 'Click Map to Place Block...' : 'Mark Road Blocked'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${pinMode === 'safe-point' ? 'btn-safe' : ''}`}
            onClick={() => setPinMode((p) => (p === 'safe-point' ? null : 'safe-point'))}
          >
            <MapPinPlus size={13} />
            {pinMode === 'safe-point' ? 'Click Map to Place Safe Point...' : 'Mark Safe Point'}
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        className="map-svg"
        style={{ height: 500, cursor: pinMode ? 'crosshair' : undefined }}
        viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
        role="img"
        aria-label={`Private offline city map for ${cityMap.cityName}`}
        onClick={(e) => void handleSvgClick(e)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.16 : -0.16;
          setZoom((z) => Math.max(0.75, Math.min(3.5, +(z + delta).toFixed(2))));
        }}
      >
        <rect x="-500" y="-400" width="2000" height="1400" fill="#f1f5f9" />
        <rect x="0" y="0" width="1000" height="600" fill="#f8fafc" stroke="#cbd5e1" />

        {/* Cached Offline Raster Street Tiles (5x3 grid = 1000x600 exact) */}
        {layers.tiles &&
          cityMap.tiles?.map((t) => {
            const tileW = 1000 / (cityMap.gridCols ?? 5);
            const tileH = 600 / (cityMap.gridRows ?? 3);
            return (
              <image
                key={`${t.z}-${t.x}-${t.y}`}
                href={t.dataUrl}
                x={t.col * tileW}
                y={t.row * tileH}
                width={tileW}
                height={tileH}
                preserveAspectRatio="none"
              />
            );
          })}

        {/* Waterways */}
        {layers.waterways &&
          cityMap.waterways.map((w) => (
            <polyline
              key={w.id}
              points={w.points.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#93c5fd"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

        {/* Local & Secondary Streets */}
        {layers.localRoads &&
          cityMap.roads
            .filter((r) => r.highwayClass !== 'major')
            .map((r) => {
              const highlighted = highlightedRoadIds.has(r.id);
              return (
                <polyline
                  key={r.id}
                  data-map-interactive="true"
                  style={{ cursor: 'pointer' }}
                  points={r.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={
                    highlighted
                      ? '#0284c7'
                      : r.highwayClass === 'secondary'
                        ? '#94a3b8'
                        : '#cbd5e1'
                  }
                  strokeWidth={
                    highlighted ? 3.5 : r.highwayClass === 'secondary' ? 2.2 : 1.3
                  }
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  onClick={() => setSelected({ kind: 'road', data: r })}
                />
              );
            })}

        {/* Major Roads */}
        {layers.majorRoads &&
          cityMap.roads
            .filter((r) => r.highwayClass === 'major')
            .map((r) => {
              const highlighted = highlightedRoadIds.has(r.id);
              return (
                <polyline
                  key={r.id}
                  data-map-interactive="true"
                  style={{ cursor: 'pointer' }}
                  points={r.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={highlighted ? '#0284c7' : '#475569'}
                  strokeWidth={highlighted ? 4.2 : 3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  onClick={() => setSelected({ kind: 'road', data: r })}
                />
              );
            })}

        {/* Facilities */}
        {filteredFacilities.map((fac) => {
          const fill =
            fac.category === 'medical'
              ? '#b91c1c'
              : fac.category === 'emergency'
                ? '#b45309'
                : '#0f766e';
          return (
            <g
              key={fac.id}
              data-map-interactive="true"
              style={{ cursor: 'pointer' }}
              transform={`translate(${fac.position.x}, ${fac.position.y})`}
              onClick={() => setSelected({ kind: 'facility', data: fac })}
            >
              <circle r="6" fill={fill} stroke="#ffffff" strokeWidth="1.5" />
              {zoom >= 1.25 && (
                <text
                  y="-9"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#0f172a"
                >
                  {fac.name.slice(0, 20)}
                </text>
              )}
            </g>
          );
        })}

        {/* Private Local Disaster Markers */}
        {layers.markers &&
          cityMap.localMarkers.map((m) => (
            <g
              key={m.id}
              data-map-interactive="true"
              style={{ cursor: 'pointer' }}
              transform={`translate(${m.position.x}, ${m.position.y})`}
              onClick={() => setSelected({ kind: 'marker', data: m })}
            >
              <polygon
                points="0,-10 9,7 -9,7"
                fill={markerColor(m.kind)}
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <rect
                x="-46"
                y="9"
                width="92"
                height="14"
                rx="3"
                fill="#0f172a"
                fillOpacity="0.88"
              />
              <text y="19" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#ffffff">
                {m.label.slice(0, 18)}
              </text>
            </g>
          ))}
      </svg>

      <div className="map-legend">
        <span className="legend-item">
          <span style={{ width: 14, height: 3, background: '#475569', display: 'inline-block' }} />
          Major Road
        </span>
        <span className="legend-item">
          <span style={{ width: 14, height: 3, background: '#93c5fd', display: 'inline-block' }} />
          Waterway
        </span>
        <span className="legend-item">
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#b91c1c', display: 'inline-block' }} />
          Hospital / Clinic
        </span>
        <span className="legend-item">
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#0f766e', display: 'inline-block' }} />
          Shelter / Civic Hub
        </span>
        <span className="legend-item">
          <span style={{ width: 0, height: 0, borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderBottom: '10px solid #b91c1c', display: 'inline-block' }} />
          My Private Pin
        </span>
        <span className="tabular" style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-muted)' }}>
          Center: {cityMap.bbox.centerLat}, {cityMap.bbox.centerLon} · Downloaded{' '}
          {new Date(cityMap.downloadedAtIso).toLocaleString()}
        </span>
      </div>

      <DetailDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          selected?.kind === 'facility'
            ? selected.data.name
            : selected?.kind === 'road'
              ? selected.data.name
              : selected?.kind === 'marker'
                ? selected.data.label
                : ''
        }
        subtitle={`Private Offline City Feature · ${cityMap.cityName}`}
      >
        {selected?.kind === 'facility' && (
          <>
            <StatusBadge
              label={`${selected.data.category.toUpperCase()} (${selected.data.amenityRaw})`}
              tone={selected.data.category === 'medical' ? 'danger' : 'safe'}
            />
            <div className="list-item-card">
              <div className="tabular">
                <strong>Coordinates:</strong> {selected.data.lat.toFixed(5)},{' '}
                {selected.data.lon.toFixed(5)}
              </div>
              <div>
                <strong>Offline Source:</strong> {cityMap.sourceLabel}
              </div>
            </div>
          </>
        )}

        {selected?.kind === 'road' && (
          <div className="list-item-card">
            <div>
              <strong>Street / Road:</strong> {selected.data.name}
            </div>
            <div>
              <strong>Class:</strong> {selected.data.highwayClass}
            </div>
            <div>
              <strong>Storage:</strong> Cached locally in your browser&apos;s private IndexedDB
            </div>
          </div>
        )}

        {selected?.kind === 'marker' && (
          <>
            <StatusBadge label={selected.data.kind} tone="warn" />
            <div className="list-item-card">
              <div>{selected.data.note}</div>
              <div className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Saved locally: {new Date(selected.data.createdAtIso).toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              onClick={async () => {
                const next = cityMap.localMarkers.filter(
                  (m) => m.id !== selected.data.id,
                );
                setSelected(null);
                await onUpdateLocalMarkers(cityMap.id, next);
              }}
            >
              <Trash2 size={13} /> Delete Private Pin
            </button>
          </>
        )}
      </DetailDrawer>
    </div>
  );
};
