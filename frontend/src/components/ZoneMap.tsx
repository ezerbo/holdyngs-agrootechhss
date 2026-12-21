'use client';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet';
import { ZONE_COLORS } from '@/lib/zoneColors';

type LngLat = [number, number];

/** Ray casting — the same test the worker runs server-side (`pipeline.parcel_mask`). */
function pointInRing(lng: number, lat: number, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat;
    if (crosses && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Evenly thin a point list so the map stays responsive with very dense zones. */
function sampleEvenly<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const stride = items.length / max;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(items[Math.floor(i * stride)]);
  return out;
}

function parseRing(farmGeojson: string | null | undefined): LngLat[] | null {
  if (!farmGeojson) return null;
  try {
    const geo = JSON.parse(farmGeojson);
    const ring = geo?.coordinates?.[0];
    if (!Array.isArray(ring) || ring.length < 3) return null;
    return ring as LngLat[];
  } catch {
    return null;
  }
}

type ZoneFeature = { zone: string; points: LngLat[] };

function parseZones(zonesGeojson: string | null | undefined, ring: LngLat[] | null): ZoneFeature[] {
  if (!zonesGeojson) return [];
  let parsed: any;
  try {
    parsed = JSON.parse(zonesGeojson);
  } catch {
    return [];
  }
  const features = parsed?.features;
  if (!Array.isArray(features)) return [];

  return features.map((f: any) => {
    const zone = f?.properties?.zone ?? '?';
    const coords: LngLat[] = f?.geometry?.coordinates ?? [];
    // Defence in depth: even if the worker ever mis-clips a point, the map never shows
    // a zone outside the field the customer actually drew.
    const points = ring ? coords.filter(([lng, lat]) => pointInRing(lng, lat, ring)) : coords;
    return { zone, points: sampleEvenly(points, 600) };
  });
}

function FitToRing({ ring, expanded }: { ring: LngLat[]; expanded: boolean }) {
  const map = useMap();

  // The map sits inside a card in a flex/grid layout, so its container can still be
  // resizing (columns settling, webfonts swapping in) after Leaflet takes its first
  // measurement. Left alone, Leaflet keeps that stale size: the canvas — and every zone
  // point drawn on it — ends up positioned for a box that no longer matches what's on
  // screen, which reads as "the zones don't appear". A ResizeObserver keeps it honest.
  useEffect(() => {
    const container = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(container);
    return () => ro.disconnect();
  }, [map]);

  useEffect(() => {
    if (ring.length < 3) return;
    const bounds = ring.map(([lng, lat]) => [lat, lng] as [number, number]);
    map.invalidateSize();
    map.fitBounds(bounds, { padding: [24, 24] });
  }, [map, ring]);

  // Expanding/collapsing resizes the container in one go: re-measure, then re-frame the
  // parcel for the new size. Wheel zoom only when the map owns the screen, so it never
  // hijacks page scrolling in the inline card.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      map.invalidateSize();
      if (ring.length >= 3) {
        map.fitBounds(ring.map(([lng, lat]) => [lat, lng] as [number, number]), { padding: [24, 24] });
      }
    });
    if (expanded) map.scrollWheelZoom.enable(); else map.scrollWheelZoom.disable();
    return () => cancelAnimationFrame(id);
  }, [map, ring, expanded]);

  return null;
}

export default function ZoneMap({
  farmGeojson, zonesGeojson, locale = 'fr', expanded = false, heightClass = 'h-72',
}: {
  farmGeojson: string | null | undefined;
  zonesGeojson: string | null | undefined;
  locale?: string;
  /** Set by the results page's expand control; the map is never remounted for it. */
  expanded?: boolean;
  /** Height of the box the map fills (the map itself is always h-full). */
  heightClass?: string;
}) {
  const fr = locale === 'fr';
  const ring = useMemo(() => parseRing(farmGeojson), [farmGeojson]);
  const zones = useMemo(() => parseZones(zonesGeojson, ring), [zonesGeojson, ring]);

  if (!ring) {
    return (
      <div className={`${heightClass} w-full rounded-xl border border-ligne bg-vert-clair flex items-center justify-center text-muted text-sm`}>
        {fr ? 'Limites de la parcelle indisponibles' : 'Parcel boundary unavailable'}
      </div>
    );
  }

  const boundary = ring.map(([lng, lat]) => [lat, lng] as [number, number]);

  return (
    <div className={`${heightClass} w-full`}>
    <MapContainer
      preferCanvas
      center={boundary[0]}
      zoom={16}
      scrollWheelZoom={false}
      className="h-full w-full z-0"
      style={{ borderRadius: '12px', border: '1px solid #E1E8E1', overflow: 'hidden' }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='© <a href="https://openstreetmap.org">OpenStreetMap</a>'
      />
      <FitToRing ring={ring} expanded={expanded} />

      {/* The boundary the customer drew — every zone below must stay inside it. */}
      <Polygon
        positions={boundary}
        pathOptions={{ color: '#14532D', weight: 2.5, dashArray: '6 4', fill: false }}
      />

      {zones.map((z, zi) => {
        const color = ZONE_COLORS[zi % ZONE_COLORS.length];
        return z.points.map(([lng, lat], pi) => (
          <CircleMarker
            key={`${z.zone}-${pi}`}
            center={[lat, lng]}
            radius={4}
            pathOptions={{ color, fillColor: color, fillOpacity: 0.75, weight: 0 }}
            interactive={false}
          />
        ));
      })}
    </MapContainer>
    </div>
  );
}
