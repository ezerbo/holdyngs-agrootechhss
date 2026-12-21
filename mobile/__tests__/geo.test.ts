import { DEFAULT_WALK, initialWalk, walkOutline, walkReducer, walkStats, type WalkState } from '../src/geo/gpsWalk';
import { areaHa, checkPolygon, distanceM, selfIntersects, simplify, toRing } from '../src/geo/polygon';
import { parseProperties, parseRing, parseZones, pointInRing } from '../src/geo/zones';

// ~100 m x 100 m square near Ouagadougou = ~1 ha
const lat0 = 12.37, lng0 = -1.52;
const dLat = 100 / 111_320, dLng = 100 / (111_320 * Math.cos((lat0 * Math.PI) / 180));
const square = [
  { lat: lat0, lng: lng0 }, { lat: lat0, lng: lng0 + dLng },
  { lat: lat0 + dLat, lng: lng0 + dLng }, { lat: lat0 + dLat, lng: lng0 },
];

describe('polygon', () => {
  it('estimates the area like the web map (≈1 ha)', () => {
    expect(areaHa(square)).toBeCloseTo(1, 1);
    expect(areaHa(square.slice(0, 2))).toBe(0);
  });
  it('builds a closed [lng, lat] ring', () => {
    const ring = toRing(square);
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual([lng0, lat0]);
    expect(ring[4]).toEqual(ring[0]);
  });
  it('detects a bow-tie outline', () => {
    expect(selfIntersects(square)).toBe(false);
    expect(selfIntersects([square[0], square[2], square[1], square[3]])).toBe(true);
  });
  it('explains why an outline cannot be sent', () => {
    expect(checkPolygon(square.slice(0, 2))).toEqual({ ok: false, reason: 'tooFewPoints' });
    expect(checkPolygon([square[0], square[2], square[1], square[3]])).toEqual({ ok: false, reason: 'selfIntersects' });
    const tiny = [{ lat: lat0, lng: lng0 }, { lat: lat0, lng: lng0 + 0.000001 }, { lat: lat0 + 0.000001, lng: lng0 }];
    expect(checkPolygon(tiny)).toMatchObject({ ok: false });
    const ok = checkPolygon(square);
    expect(ok.ok && ok.ring.length).toBe(5);
  });
  it('drops duplicate taps', () => {
    expect(checkPolygon([square[0], square[0], square[1], square[2], square[2]]).ok).toBe(true);
  });
  it('keeps only the corners of a densely walked edge', () => {
    const dense = [];
    for (let i = 0; i <= 10; i++) dense.push({ lat: lat0, lng: lng0 + (dLng * i) / 10 });
    dense.push(square[2], square[3]);
    expect(simplify(dense)).toEqual([square[0], square[1], square[2], square[3]]);
  });
  it('measures distance in metres', () => {
    expect(distanceM(square[0], square[1])).toBeCloseTo(100, 0);
  });
});

describe('GPS walk', () => {
  const fix = (lat: number, lng: number, accuracy: number | null = 4) => ({ type: 'fix' as const, fix: { lat, lng, accuracy, timestamp: 0 } });

  it('ignores fixes until walking starts, but tracks the position', () => {
    const s = walkReducer(initialWalk, fix(lat0, lng0));
    expect(s.track).toHaveLength(0);
    expect(s.last?.lat).toBe(lat0);
  });

  it('drops inaccurate fixes and jitter below the minimum step', () => {
    let s = walkReducer(initialWalk, { type: 'start' });
    s = walkReducer(s, fix(lat0, lng0));
    s = walkReducer(s, fix(lat0 + 0.0000045, lng0));           // ~0.5 m: jitter
    s = walkReducer(s, fix(lat0 + 0.001, lng0, DEFAULT_WALK.maxAccuracyM + 1)); // poor accuracy
    s = walkReducer(s, fix(lat0 + 0.00005, lng0));             // ~5.5 m: kept
    expect(s.track).toHaveLength(2);
    expect(s.rejected).toBe(1);
  });

  it('pauses, resumes, undoes and finishes', () => {
    let s: WalkState = walkReducer(initialWalk, { type: 'start' });
    for (const p of square) s = walkReducer(s, fix(p.lat, p.lng));
    s = walkReducer(s, { type: 'pause' });
    s = walkReducer(s, fix(lat0 + 0.01, lng0));               // ignored while paused
    expect(s.track).toHaveLength(4);
    s = walkReducer(s, { type: 'resume' });
    s = walkReducer(s, { type: 'undo' });
    expect(s.track).toHaveLength(3);
    s = walkReducer(s, { type: 'finish' });
    expect(s.status).toBe('done');
    expect(walkReducer(initialWalk, { type: 'finish' }).status).toBe('idle'); // nothing to finish
  });

  it('reports live stats and a clean outline', () => {
    let s = walkReducer(initialWalk, { type: 'start' });
    for (const p of square) {
      for (let i = 0; i < 10; i++) s = walkReducer(s, fix(p.lat + (dLat * i) / 1000, p.lng)); // noise-free extra points
    }
    s = walkReducer(s, fix(lat0 + 0.00002, lng0 + 0.00002));
    const st = walkStats(s);
    expect(st.points).toBeGreaterThan(4);
    expect(st.toStartM).toBeLessThan(5);
    expect(checkPolygon(walkOutline(s)).ok).toBe(true);
  });

  it('restores a persisted walk as paused', () => {
    const s = walkReducer(initialWalk, { type: 'restore', track: square });
    expect(s.status).toBe('paused');
    expect(s.track).toEqual(square);
  });
});

describe('zones', () => {
  const ring = toRing(square) as [number, number][];
  it('tests points against the boundary', () => {
    expect(pointInRing(lng0 + dLng / 2, lat0 + dLat / 2, ring)).toBe(true);
    expect(pointInRing(lng0 - 0.01, lat0, ring)).toBe(false);
  });
  it('parses zones and clips points outside the field', () => {
    const geo = JSON.stringify({ features: [{ properties: { zone: 'A' }, geometry: { coordinates: [[lng0 + dLng / 2, lat0 + dLat / 2], [lng0 - 1, lat0]] } }] });
    const z = parseZones(geo, ring);
    expect(z).toEqual([{ zone: 'A', color: '#1E7A3C', points: [[lng0 + dLng / 2, lat0 + dLat / 2]] }]);
    expect(parseZones('not json', ring)).toEqual([]);
  });
  it('parses the farm boundary and zone properties defensively', () => {
    expect(parseRing(JSON.stringify({ type: 'Polygon', coordinates: [ring] }))).toEqual(ring);
    expect(parseRing(null)).toBeNull();
    expect(parseProperties('{"A":{"areaHa":1,"elements":{}}}')).toEqual({ A: { areaHa: 1, elements: {} } });
    expect(parseProperties('x')).toBeNull();
  });
});
