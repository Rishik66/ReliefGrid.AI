import type {
  CitySearchResult,
  GeoBoundingBox,
  OfflineCityMap,
  OfflineFacilityFeature,
  OfflineRasterTile,
  OfflineRoadFeature,
  OfflineWaterwayFeature,
} from '../types/offlineMap';
import type { Point2D } from '../types/reliefgrid';

const CANVAS_W = 1000;
const CANVAS_H = 600;
const PADDING = 32;

const OVERPASS_ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

export function latLonToTile(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

export function tileToLatLon(x: number, y: number, zoom: number): { lat: number; lon: number } {
  const n = 2 ** zoom;
  const lon = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lon };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode map tile.'));
    reader.readAsDataURL(blob);
  });
}

export function clampBoundingBox(
  south: number,
  north: number,
  west: number,
  east: number,
  maxHalfSpanDeg = 0.022,
): GeoBoundingBox {
  const centerLat = (south + north) / 2;
  const centerLon = (west + east) / 2;
  const halfLat = Math.min(Math.max((north - south) / 2, 0.014), maxHalfSpanDeg);
  const cosLat = Math.max(0.25, Math.cos((centerLat * Math.PI) / 180));
  const halfLon = Math.min(Math.max((east - west) / 2, 0.014 / cosLat), maxHalfSpanDeg / cosLat);

  return {
    south: +(centerLat - halfLat).toFixed(5),
    north: +(centerLat + halfLat).toFixed(5),
    west: +(centerLon - halfLon).toFixed(5),
    east: +(centerLon + halfLon).toFixed(5),
    centerLat: +centerLat.toFixed(5),
    centerLon: +centerLon.toFixed(5),
  };
}

export function projectLatLonToCanvas(
  lat: number,
  lon: number,
  bbox: GeoBoundingBox,
): Point2D {
  const cosLat = Math.max(0.25, Math.cos((bbox.centerLat * Math.PI) / 180));
  const lonSpan = Math.max(0.001, (bbox.east - bbox.west) * cosLat);
  const latSpan = Math.max(0.001, bbox.north - bbox.south);

  const usableW = CANVAS_W - PADDING * 2;
  const usableH = CANVAS_H - PADDING * 2;
  const scale = Math.min(usableW / lonSpan, usableH / latSpan);

  const projectedW = lonSpan * scale;
  const projectedH = latSpan * scale;
  const offsetX = (CANVAS_W - projectedW) / 2;
  const offsetY = (CANVAS_H - projectedH) / 2;

  const x = offsetX + (lon - bbox.west) * cosLat * scale;
  const y = offsetY + (bbox.north - lat) * scale;

  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
  };
}

interface PhotonFeature {
  properties: {
    osm_id?: number;
    name?: string;
    city?: string;
    state?: string;
    country?: string;
  };
  geometry: {
    coordinates: [number, number];
  };
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  boundingbox: [string, string, string, string];
}

export async function searchCityOnNominatim(query: string): Promise<CitySearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // Primary: Photon (OpenStreetMap-backed, CORS-enabled)
  try {
    const photonUrl = `https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(photonUrl, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const json = (await res.json()) as { features?: PhotonFeature[] };
      const features = json.features ?? [];
      if (features.length > 0) {
        return features.map((f, idx) => {
          const [lon, lat] = f.geometry.coordinates;
          const p = f.properties;
          const cityName = p.name || p.city || trimmed;
          const parts = [p.name, p.city !== p.name ? p.city : undefined, p.state, p.country].filter(
            Boolean,
          );
          return {
            placeId: `photon-${p.osm_id ?? idx}-${lat.toFixed(3)}`,
            cityName,
            displayName: parts.join(', ') || cityName,
            bbox: clampBoundingBox(lat - 0.022, lat + 0.022, lon - 0.022, lon + 0.022),
          };
        });
      }
    }
  } catch {
    // fallback to Nominatim below
  }

  // Secondary fallback: Nominatim
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=0&q=${encodeURIComponent(
    trimmed,
  )}`;

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`City search returned HTTP ${res.status}.`);
  }

  const items = (await res.json()) as NominatimItem[];
  return items.map((item) => {
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    const cityName = item.name || item.display_name.split(',')[0].trim();
    return {
      placeId: String(item.place_id),
      cityName,
      displayName: item.display_name,
      bbox: clampBoundingBox(lat - 0.022, lat + 0.022, lon - 0.022, lon + 0.022),
    };
  });
}

interface OverpassElement {
  type: 'node' | 'way';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  geometry?: { lat: number; lon: number }[];
  tags?: Record<string, string>;
}

function classifyHighway(hw: string): OfflineRoadFeature['highwayClass'] {
  if (
    hw === 'motorway' ||
    hw === 'trunk' ||
    hw === 'primary' ||
    hw === 'motorway_link' ||
    hw === 'trunk_link' ||
    hw === 'primary_link'
  ) {
    return 'major';
  }
  if (hw === 'secondary' || hw === 'tertiary' || hw === 'secondary_link') {
    return 'secondary';
  }
  return 'local';
}

function classifyFacility(amenity: string): OfflineFacilityFeature['category'] {
  if (amenity === 'hospital' || amenity === 'clinic' || amenity === 'doctors') {
    return 'medical';
  }
  if (amenity === 'fire_station' || amenity === 'police') {
    return 'emergency';
  }
  if (amenity === 'fuel' || amenity === 'marketplace') {
    return 'supply';
  }
  return 'shelter';
}

function simplifyGeometry(
  pts: { lat: number; lon: number }[],
  bbox: GeoBoundingBox,
  maxPoints = 18,
): Point2D[] {
  if (pts.length <= maxPoints) {
    return pts.map((p) => projectLatLonToCanvas(p.lat, p.lon, bbox));
  }
  const step = Math.ceil(pts.length / maxPoints);
  const sampled: Point2D[] = [];
  for (let i = 0; i < pts.length; i += step) {
    sampled.push(projectLatLonToCanvas(pts[i].lat, pts[i].lon, bbox));
  }
  const last = pts[pts.length - 1];
  sampled.push(projectLatLonToCanvas(last.lat, last.lon, bbox));
  return sampled;
}

export function parseOverpassCityPayload(
  elements: OverpassElement[],
  cityName: string,
  displayName: string,
  bbox: GeoBoundingBox,
): OfflineCityMap {
  const roads: OfflineRoadFeature[] = [];
  const waterways: OfflineWaterwayFeature[] = [];
  const facilities: OfflineFacilityFeature[] = [];

  for (const el of elements) {
    const tags = el.tags ?? {};

    if (el.type === 'way' && tags.highway && el.geometry && el.geometry.length >= 2) {
      if (roads.length < 750) {
        roads.push({
          id: `way-${el.id}`,
          name: tags.name || `${tags.highway} road`,
          highwayClass: classifyHighway(tags.highway),
          points: simplifyGeometry(el.geometry, bbox),
        });
      }
      continue;
    }

    if (el.type === 'way' && tags.waterway && el.geometry && el.geometry.length >= 2) {
      if (waterways.length < 150) {
        waterways.push({
          id: `water-${el.id}`,
          name: tags.name || tags.waterway,
          waterwayType: tags.waterway,
          points: simplifyGeometry(el.geometry, bbox),
        });
      }
      continue;
    }

    if (tags.amenity) {
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      if (lat !== undefined && lon !== undefined && facilities.length < 220) {
        facilities.push({
          id: `fac-${el.type}-${el.id}`,
          name: tags.name || `${tags.amenity.replace('_', ' ')}`,
          category: classifyFacility(tags.amenity),
          amenityRaw: tags.amenity,
          position: projectLatLonToCanvas(lat, lon, bbox),
          lat,
          lon,
        });
      }
    }
  }

  const baseMap: OfflineCityMap = {
    id: `offline-${cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    cityName,
    displayName,
    sourceLabel: 'OpenStreetMap (Cached Locally)',
    isPrivateLocal: true,
    downloadedAtIso: new Date().toISOString(),
    sizeBytes: 0,
    bbox,
    roads,
    waterways,
    facilities,
    localMarkers: [],
  };

  baseMap.sizeBytes = new TextEncoder().encode(JSON.stringify(baseMap)).length;
  return baseMap;
}

export async function downloadCityMapFromOSM(
  city: CitySearchResult,
  onProgress?: (stage: string) => void,
): Promise<OfflineCityMap> {
  const zoom = 13;
  const cols = 5;
  const rows = 3;
  const centerTile = latLonToTile(city.bbox.centerLat, city.bbox.centerLon, zoom);
  const startX = centerTile.x - Math.floor(cols / 2);
  const startY = centerTile.y - Math.floor(rows / 2);

  // Compute exact geographic bounds of the 5x3 Slippy tile grid
  const topLeft = tileToLatLon(startX, startY, zoom);
  const bottomRight = tileToLatLon(startX + cols, startY + rows, zoom);
  const tileBbox: GeoBoundingBox = {
    west: +topLeft.lon.toFixed(5),
    north: +topLeft.lat.toFixed(5),
    east: +bottomRight.lon.toFixed(5),
    south: +bottomRight.lat.toFixed(5),
    centerLat: +((topLeft.lat + bottomRight.lat) / 2).toFixed(5),
    centerLon: +((topLeft.lon + bottomRight.lon) / 2).toFixed(5),
  };

  onProgress?.(`Downloading ${cols * rows} offline map tiles for ${city.cityName}...`);

  const tiles: OfflineRasterTile[] = [];
  for (let row = 0; row < rows; row++) {
    onProgress?.(`Downloading map tiles row ${row + 1} of ${rows} for ${city.cityName}...`);
    const rowResults = await Promise.all(
      Array.from({ length: cols }, async (_, col) => {
        const tx = startX + col;
        const ty = startY + row;
        const urls = [
          `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`,
          `https://a.tile.openstreetmap.fr/hot/${zoom}/${tx}/${ty}.png`,
        ];
        for (const url of urls) {
          try {
            const res = await fetch(url);
            if (!res.ok) continue;
            const blob = await res.blob();
            const dataUrl = await blobToDataUrl(blob);
            return { z: zoom, x: tx, y: ty, col, row, dataUrl };
          } catch {
            // try fallback mirror
          }
        }
        throw new Error(`Failed to fetch map tile ${zoom}/${tx}/${ty}`);
      }),
    );
    tiles.push(...rowResults);
  }

  // Best-effort Overpass vector overlay (roads/hospitals/shelters); tile map succeeds even if Overpass rate-limits
  let vectorOverlay: OfflineCityMap | null = null;
  try {
    onProgress?.('Fetching optional hospital & road overlay...');
    const bboxStr = `${city.bbox.south},${city.bbox.west},${city.bbox.north},${city.bbox.east}`;
    const query = `
[out:json][timeout:8];
(
  way["highway"~"^(motorway|trunk|primary|secondary)$"](${bboxStr});
  nwr["amenity"~"^(hospital|clinic|fire_station|shelter)$"](${bboxStr});
);
out center geom;
`.trim();
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(6500),
        });
        if (!res.ok) continue;
        const text = await res.text();
        if (!text.trim().startsWith('{')) continue;
        const json = JSON.parse(text) as { elements?: OverpassElement[]; error?: string };
        if (json.error || !Array.isArray(json.elements)) continue;
        vectorOverlay = parseOverpassCityPayload(
          json.elements,
          city.cityName,
          city.displayName,
          tileBbox,
        );
        break;
      } catch {
        // continue
      }
    }
  } catch {
    // ignore optional vector overlay error
  }

  onProgress?.('Saving offline map privately to IndexedDB...');
  const offlineMap: OfflineCityMap = {
    id: `offline-${city.cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    cityName: city.cityName,
    displayName: city.displayName,
    sourceLabel: 'OpenStreetMap (Cached Locally)',
    isPrivateLocal: true,
    downloadedAtIso: new Date().toISOString(),
    sizeBytes: 0,
    bbox: tileBbox,
    tileZoom: zoom,
    gridCols: cols,
    gridRows: rows,
    tiles,
    roads: vectorOverlay?.roads ?? [],
    waterways: vectorOverlay?.waterways ?? [],
    facilities: vectorOverlay?.facilities ?? [],
    localMarkers: [],
  };

  offlineMap.sizeBytes = new TextEncoder().encode(JSON.stringify(offlineMap)).length;
  return offlineMap;
}

/**
 * Generates an explicit synthetic demo offline city pack ONLY when the operator
 * selects an offline fallback pack for testing without internet access.
 */
export function buildSyntheticOfflineCityPack(cityName = 'Riverbend Demo City'): OfflineCityMap {
  const bbox = clampBoundingBox(12.94, 13.0, 80.22, 80.28);
  const pack: OfflineCityMap = {
    id: `offline-demo-${cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    cityName,
    displayName: `${cityName} (Synthetic Offline Demo Pack)`,
    sourceLabel: 'Demo Offline City Pack (Synthetic)',
    isPrivateLocal: true,
    downloadedAtIso: new Date().toISOString(),
    sizeBytes: 0,
    bbox,
    roads: [
      {
        id: 'demo-r1',
        name: 'North Arterial Blvd',
        highwayClass: 'major',
        points: [
          { x: 90, y: 120 },
          { x: 480, y: 105 },
          { x: 910, y: 145 },
        ],
      },
      {
        id: 'demo-r2',
        name: 'Central Civic Ave',
        highwayClass: 'major',
        points: [
          { x: 110, y: 295 },
          { x: 500, y: 280 },
          { x: 890, y: 310 },
        ],
      },
      {
        id: 'demo-r3',
        name: 'West Perimeter Hwy',
        highwayClass: 'secondary',
        points: [
          { x: 160, y: 95 },
          { x: 150, y: 320 },
          { x: 185, y: 520 },
        ],
      },
      {
        id: 'demo-r4',
        name: 'East Relief Corridor',
        highwayClass: 'secondary',
        points: [
          { x: 780, y: 110 },
          { x: 810, y: 310 },
          { x: 790, y: 505 },
        ],
      },
      {
        id: 'demo-r5',
        name: 'South Basin Link',
        highwayClass: 'local',
        points: [
          { x: 185, y: 490 },
          { x: 520, y: 475 },
          { x: 790, y: 495 },
        ],
      },
    ],
    waterways: [
      {
        id: 'demo-w1',
        name: 'Main Basin Channel',
        waterwayType: 'river',
        points: [
          { x: 50, y: 390 },
          { x: 350, y: 365 },
          { x: 670, y: 345 },
          { x: 950, y: 375 },
        ],
      },
    ],
    facilities: [
      {
        id: 'demo-f1',
        name: 'Central General Hospital',
        category: 'medical',
        amenityRaw: 'hospital',
        position: { x: 490, y: 215 },
        lat: 12.978,
        lon: 80.251,
      },
      {
        id: 'demo-f2',
        name: 'North High School Shelter',
        category: 'shelter',
        amenityRaw: 'school',
        position: { x: 260, y: 160 },
        lat: 12.984,
        lon: 80.236,
      },
      {
        id: 'demo-f3',
        name: 'East Fire & Rescue Station',
        category: 'emergency',
        amenityRaw: 'fire_station',
        position: { x: 800, y: 240 },
        lat: 12.974,
        lon: 80.268,
      },
      {
        id: 'demo-f4',
        name: 'South Community Relief Center',
        category: 'shelter',
        amenityRaw: 'community_centre',
        position: { x: 525, y: 470 },
        lat: 12.952,
        lon: 80.252,
      },
    ],
    localMarkers: [],
  };
  pack.sizeBytes = new TextEncoder().encode(JSON.stringify(pack)).length;
  return pack;
}
