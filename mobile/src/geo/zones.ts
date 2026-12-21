/** Port of the web ZoneMap parsing (frontend/src/components/ZoneMap.tsx). */
export type LngLat = [number, number];

/** Shared with the web legend (frontend/src/lib/zoneColors.ts). */
export const ZONE_COLORS = ['#1E7A3C', '#F5A623', '#66BB6A', '#FBC02D', '#2E7D32', '#A5D6A7'];

/** Ray casting — the same test the worker runs server-side (`pipeline.parcel_mask`). */
export function pointInRing(lng: number, lat: number, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat;
    if (crosses && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function sampleEvenly<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const stride = items.length / max;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(items[Math.floor(i * stride)]);
  return out;
}

export function parseRing(farmGeojson: string | null | undefined): LngLat[] | null {
  if (!farmGeojson) return null;
  try {
    const ring = JSON.parse(farmGeojson)?.coordinates?.[0];
    return Array.isArray(ring) && ring.length >= 3 ? (ring as LngLat[]) : null;
  } catch {
    return null;
  }
}

export type ZoneFeature = { zone: string; color: string; points: LngLat[] };

export function parseZones(zonesGeojson: string | null | undefined, ring: LngLat[] | null, max = 600): ZoneFeature[] {
  if (!zonesGeojson) return [];
  let parsed: any;
  try { parsed = JSON.parse(zonesGeojson); } catch { return []; }
  const features = parsed?.features;
  if (!Array.isArray(features)) return [];
  return features.map((f: any, i: number) => {
    const coords: LngLat[] = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
    // Never show a zone point outside the field the customer drew.
    const points = ring ? coords.filter(([lng, lat]) => pointInRing(lng, lat, ring)) : coords;
    return { zone: String(f?.properties?.zone ?? '?'), color: ZONE_COLORS[i % ZONE_COLORS.length], points: sampleEvenly(points, max) };
  });
}

export type SoilElement = { value: number; unit?: string; rating: string };
export type ZoneProps = { areaHa: number; elements: Record<string, SoilElement> };

export function parseProperties(json: string | null | undefined): Record<string, ZoneProps> | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json);
    return o && typeof o === 'object' ? (o as Record<string, ZoneProps>) : null;
  } catch {
    return null;
  }
}
