import { describe, expect, it } from 'vitest';
import {
  buildSyntheticOfflineCityPack,
  clampBoundingBox,
  latLonToTile,
  parseOverpassCityPayload,
  projectLatLonToCanvas,
  tileToLatLon,
} from './cityMapDownloader';

describe('Offline City Map Downloader & Projection', () => {
  it('clamps oversized city bounding boxes to a fast downloadable radius', () => {
    const bbox = clampBoundingBox(12.5, 13.5, 79.8, 80.8, 0.022);
    expect(bbox.north - bbox.south).toBeCloseTo(0.044, 3);
    expect(bbox.centerLat).toBe(13);
    expect(bbox.centerLon).toBe(80.3);
  });

  it('projects lat/lon inside the 1000x600 viewport bounds', () => {
    const bbox = clampBoundingBox(12.95, 13.0, 80.22, 80.28);
    const centerPt = projectLatLonToCanvas(bbox.centerLat, bbox.centerLon, bbox);
    expect(centerPt.x).toBeGreaterThan(100);
    expect(centerPt.x).toBeLessThan(900);
    expect(centerPt.y).toBeGreaterThan(50);
    expect(centerPt.y).toBeLessThan(550);
  });

  it('parses Overpass ways and emergency facilities into a private local OfflineCityMap', () => {
    const bbox = clampBoundingBox(12.95, 13.0, 80.22, 80.28);
    const parsed = parseOverpassCityPayload(
      [
        {
          type: 'way',
          id: 101,
          tags: { highway: 'primary', name: 'Anna Salai' },
          geometry: [
            { lat: 12.97, lon: 80.24 },
            { lat: 12.98, lon: 80.26 },
          ],
        },
        {
          type: 'way',
          id: 202,
          tags: { waterway: 'river', name: 'Adyar River' },
          geometry: [
            { lat: 12.96, lon: 80.23 },
            { lat: 12.965, lon: 80.27 },
          ],
        },
        {
          type: 'node',
          id: 303,
          lat: 12.975,
          lon: 80.25,
          tags: { amenity: 'hospital', name: 'City Relief Hospital' },
        },
      ],
      'Chennai',
      'Chennai, Tamil Nadu, India',
      bbox,
    );

    expect(parsed.isPrivateLocal).toBe(true);
    expect(parsed.roads).toHaveLength(1);
    expect(parsed.roads[0].highwayClass).toBe('major');
    expect(parsed.waterways).toHaveLength(1);
    expect(parsed.facilities).toHaveLength(1);
    expect(parsed.facilities[0].category).toBe('medical');
    expect(parsed.sizeBytes).toBeGreaterThan(0);
  });

  it('builds a clearly labeled synthetic offline fallback pack', () => {
    const pack = buildSyntheticOfflineCityPack('Test City');
    expect(pack.sourceLabel).toBe('Demo Offline City Pack (Synthetic)');
    expect(pack.isPrivateLocal).toBe(true);
    expect(pack.roads.length).toBeGreaterThan(0);
    expect(pack.facilities.length).toBeGreaterThan(0);
  });

  it('converts lat/lon to Slippy Map tiles and back accurately', () => {
    const tile = latLonToTile(13.0827, 80.2707, 13);
    expect(tile.x).toBe(5922);
    const back = tileToLatLon(tile.x, tile.y, 13);
    expect(back.lat).toBeGreaterThan(12.9);
    expect(back.lon).toBeGreaterThan(80.1);
  });
});
