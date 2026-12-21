/** Points are { lat, lng } in WGS84 degrees throughout the app; the API wants [lng, lat]. */
export type LatLng = { lat: number; lng: number };

const R = 6371000; // mean Earth radius, metres
const rad = (d: number) => (d * Math.PI) / 180;

/**
 * Spherical polygon area in hectares — the same formula as the web FarmMap. Only a
 * preview: the backend recomputes the authoritative area with PostGIS (ST_Area geography).
 */
export function areaHa(pts: LatLng[]): number {
  if (pts.length < 3) return 0;
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += (rad(pts[j].lng) - rad(pts[i].lng)) * (2 + Math.sin(rad(pts[j].lat)) + Math.sin(rad(pts[i].lat)));
  }
  return Math.abs((a * R * R) / 2) / 10000;
}

export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function perimeterM(pts: LatLng[], closed = true): number {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += distanceM(pts[i - 1], pts[i]);
  if (closed && pts.length > 2) d += distanceM(pts[pts.length - 1], pts[0]);
  return d;
}

/** Closed [lng, lat] ring for the API (first point repeated last, like the web app). */
export function toRing(pts: LatLng[]): number[][] {
  const ring = pts.map(p => [p.lng, p.lat]);
  if (ring.length) {
    const [f, l] = [ring[0], ring[ring.length - 1]];
    if (f[0] !== l[0] || f[1] !== l[1]) ring.push([f[0], f[1]]);
  }
  return ring;
}

/** Drops consecutive duplicates (and a trailing copy of the first point). */
export function dedupe(pts: LatLng[], toleranceM = 0.5): LatLng[] {
  const out: LatLng[] = [];
  for (const p of pts) {
    if (!out.length || distanceM(out[out.length - 1], p) > toleranceM) out.push(p);
  }
  if (out.length > 1 && distanceM(out[0], out[out.length - 1]) <= toleranceM) out.pop();
  return out;
}

type XY = { x: number; y: number };

/** Local equirectangular projection in metres — fine at field scale. */
function project(pts: LatLng[]): XY[] {
  if (!pts.length) return [];
  const lat0 = rad(pts[0].lat);
  return pts.map(p => ({ x: rad(p.lng) * R * Math.cos(lat0), y: rad(p.lat) * R }));
}

function orient(a: XY, b: XY, c: XY): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsCross(p1: XY, p2: XY, p3: XY, p4: XY): boolean {
  const d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True when two non-adjacent edges of the closed outline cross (a "bow tie"). */
export function selfIntersects(pts: LatLng[]): boolean {
  const n = pts.length;
  if (n < 4) return false;
  const xy = project(pts);
  for (let i = 0; i < n; i++) {
    const a1 = xy[i], a2 = xy[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue; // adjacent edges share a vertex
      if (segmentsCross(a1, a2, xy[j], xy[(j + 1) % n])) return true;
    }
  }
  return false;
}

export type PolygonCheck =
  | { ok: true; ring: number[][]; areaHa: number }
  | { ok: false; reason: 'tooFewPoints' | 'selfIntersects' | 'tooSmall' };

/** What the "Confirm" button checks before a parcel can be sent to the API. */
export function checkPolygon(pts: LatLng[], minAreaHa = 0.001): PolygonCheck {
  const clean = dedupe(pts);
  if (clean.length < 3) return { ok: false, reason: 'tooFewPoints' };
  if (selfIntersects(clean)) return { ok: false, reason: 'selfIntersects' };
  const ha = areaHa(clean);
  if (ha < minAreaHa) return { ok: false, reason: 'tooSmall' };
  return { ok: true, ring: toRing(clean), areaHa: ha };
}

/**
 * Ramer–Douglas–Peucker on the local metric projection: a GPS walk records hundreds of
 * fixes along straight edges; keeping only the corners gives a clean, small polygon.
 */
export function simplify(pts: LatLng[], toleranceM = 1.5): LatLng[] {
  if (pts.length <= 3) return pts.slice();
  const xy = project(pts);
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = pointSegDist(xy[i], xy[s], xy[e]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (idx >= 0 && maxD > toleranceM) {
      keep[idx] = true;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out = pts.filter((_, i) => keep[i]);
  return out.length >= 3 ? out : pts.slice();
}

function pointSegDist(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
