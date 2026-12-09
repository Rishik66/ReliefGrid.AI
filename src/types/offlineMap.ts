import type { Point2D } from './reliefgrid';

export interface GeoBoundingBox {
  south: number;
  north: number;
  west: number;
  east: number;
  centerLat: number;
  centerLon: number;
}

export interface OfflineRoadFeature {
  id: string;
  name: string;
  highwayClass: 'major' | 'secondary' | 'local';
  points: Point2D[];
}

export interface OfflineWaterwayFeature {
  id: string;
  name: string;
  waterwayType: string;
  points: Point2D[];
}

export interface OfflineFacilityFeature {
  id: string;
  name: string;
  category: 'medical' | 'shelter' | 'emergency' | 'supply';
  amenityRaw: string;
  position: Point2D;
  lat: number;
  lon: number;
}

export interface OfflineLocalMarker {
  id: string;
  kind: 'road-blocked' | 'flood-hazard' | 'need-supplies' | 'safe-point';
  label: string;
  note: string;
  position: Point2D;
  createdAtIso: string;
}

export interface OfflineRasterTile {
  z: number;
  x: number;
  y: number;
  col: number;
  row: number;
  dataUrl: string;
}

export interface OfflineCityMap {
  id: string;
  cityName: string;
  displayName: string;
  sourceLabel: 'OpenStreetMap (Cached Locally)' | 'Demo Offline City Pack (Synthetic)';
  isPrivateLocal: true;
  downloadedAtIso: string;
  sizeBytes: number;
  bbox: GeoBoundingBox;
  tileZoom?: number;
  gridCols?: number;
  gridRows?: number;
  tiles?: OfflineRasterTile[];
  roads: OfflineRoadFeature[];
  waterways: OfflineWaterwayFeature[];
  facilities: OfflineFacilityFeature[];
  localMarkers: OfflineLocalMarker[];
}

export interface CitySearchResult {
  placeId: string;
  cityName: string;
  displayName: string;
  bbox: GeoBoundingBox;
}
