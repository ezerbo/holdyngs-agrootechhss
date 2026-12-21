/**
 * End-to-end check against a running backend, using the app's own client code:
 * login -> crops -> GPS-walk farm -> analysis -> mock payment -> poll -> results -> PDF.
 *
 *   API_BASE=http://localhost:8081 npm run integration
 *
 * Needs the backend with PAYMENT_GATEWAY=mock and no webhook secret, and the worker in mock
 * mode. Optional: EMAIL / PASSWORD (default: the seeded, pre-verified customer), OUT_DIR for
 * the downloaded PDF.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseMockCheckout } from '../src/api/checkout';
import { ApiError, createApiClient, isMissingRoute } from '../src/api/client';
import { Session, memorySecretStore } from '../src/auth/session';
import { initialWalk, walkOutline, walkReducer, type WalkState } from '../src/geo/gpsWalk';
import { checkPolygon } from '../src/geo/polygon';
import { parseProperties, parseRing, parseZones } from '../src/geo/zones';
import { loadCrops } from '../src/lib/crops';

const BASE = process.env.API_BASE ?? 'http://localhost:8081';
const EMAIL = process.env.EMAIL ?? 'customer@holdyngsagrootechhss.com';
const PASSWORD = process.env.PASSWORD ?? 'customer1234';
const OUT = process.env.OUT_DIR ?? join(process.cwd(), '.integration-out');
const POLL_TIMEOUT_MS = Number(process.env.POLL_TIMEOUT_MS ?? 300_000);

const session = new Session(memorySecretStore());
const api = createApiClient({
  baseUrl: BASE,
  getToken: () => session.getToken(),
  refresh: () => session.refresh(),
  onUnauthorized: () => console.error('  ! 401 not recoverable'),
});
session.attach(api);

let step = 0;
const results: { name: string; ok: boolean; detail: string }[] = [];
async function check<T>(name: string, fn: () => Promise<T>, describe: (v: T) => string = () => ''): Promise<T> {
  step++;
  const t0 = Date.now();
  try {
    const v = await fn();
    const d = describe(v);
    results.push({ name, ok: true, detail: d });
    console.log(`✔ ${String(step).padStart(2)} ${name} (${Date.now() - t0} ms)${d ? ` — ${d}` : ''}`);
    return v;
  } catch (e) {
    const msg = e instanceof ApiError ? `HTTP ${e.status}: ${e.message}` : String(e);
    results.push({ name, ok: false, detail: msg });
    console.log(`✘ ${String(step).padStart(2)} ${name} — ${msg}`);
    throw e;
  }
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Simulated walk around a ~80 m x 60 m field near Ouagadougou, with GPS noise and a bad fix. */
function simulateWalk(): WalkState {
  const [lat0, lng0] = [12.3714, -1.5197];
  const dLat = 60 / 111_320, dLng = 80 / (111_320 * Math.cos((lat0 * Math.PI) / 180));
  const corners = [[0, 0], [0, 1], [1, 1], [1, 0]].map(([a, b]) => ({ lat: lat0 + a * dLat, lng: lng0 + b * dLng }));
  let s = walkReducer(initialWalk, { type: 'start' });
  let ts = Date.now();
  let seed = 7;
  const noise = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.000006; // ~±0.3 m
  for (let c = 0; c < 4; c++) {
    const a = corners[c], b = corners[(c + 1) % 4];
    for (let i = 0; i < 25; i++) {
      const f = i / 25;
      s = walkReducer(s, { type: 'fix', fix: { lat: a.lat + (b.lat - a.lat) * f + noise(), lng: a.lng + (b.lng - a.lng) * f + noise(), accuracy: 4, timestamp: ts += 1000 } });
    }
    if (c === 1) s = walkReducer(s, { type: 'fix', fix: { lat: lat0 + 0.01, lng: lng0, accuracy: 80, timestamp: ts += 1000 } }); // rejected
  }
  return walkReducer(s, { type: 'finish' });
}

async function main() {
  console.log(`HAGROTECHHS mobile integration — ${BASE}\n`);
  mkdirSync(OUT, { recursive: true });

  await check('pricing', () => api.pricing.current(), p => `${p.amountFcfa} ${p.currency}`);

  const pair = await check('sign in (POST /api/auth/token, legacy fallback)', () => api.auth.token(EMAIL, PASSWORD),
    p => `${p.email}, verified=${p.emailVerified}, refreshToken=${p.refreshToken ? 'yes (cookieless endpoint)' : 'no (legacy /login fallback)'}`);
  await session.start(pair);

  await check('wrong password is rejected', async () => {
    try { await api.auth.token(EMAIL, 'definitely-wrong'); } catch (e) {
      if (e instanceof ApiError && e.status === 401) return 'HTTP 401';
      throw e;
    }
    throw new Error('accepted a wrong password');
  }, v => v);

  const me = await check('GET /api/auth/me (bearer)', () => api.auth.me(), m => `${m.email} role=${m.role}`);
  if (!me.emailVerified) throw new Error('integration account must be verified to pay');

  await check('PATCH /api/auth/me preferredLocale', async () => {
    try { await api.auth.updateMe({ preferredLocale: 'fr' }); return 'synced'; } catch (e) {
      if (isMissingRoute(e) || (e instanceof ApiError && e.status === 405)) return 'not on this server yet (skipped)';
      throw e;
    }
  }, v => v);

  const crops = await check('crop catalogue', () => loadCrops(api), c => `${c.length} crops`);

  const walk = simulateWalk();
  const outline = walkOutline(walk);
  const poly = checkPolygon(outline);
  if (!poly.ok) throw new Error(`walk outline invalid: ${poly.reason}`);
  console.log(`   walk: ${walk.track.length} fixes kept, ${walk.rejected} rejected → ${outline.length} corners, client ≈ ${poly.areaHa.toFixed(3)} ha`);

  const farm = await check('POST /api/farms (GPS_WALK)', () => api.farms.create({
    name: `Mobile IT ${new Date().toISOString().slice(0, 16)}`, source: 'GPS_WALK', ring: poly.ring, areaHa: 999,
  }), f => `id=${f.id.slice(0, 8)} server area=${f.areaHa} ha (client sent 999 → recomputed by PostGIS)`);
  if (Math.abs(farm.areaHa - poly.areaHa) > 0.1) throw new Error('server area should be close to the true area');

  await check('GET /api/farms (paged)', async () => {
    try {
      const p = await api.farms.list({ page: 0, size: 5 });
      if (!p.items.some(f => f.id === farm.id)) throw new Error('new farm missing from list');
      return `${p.items.length}/${p.totalElements} items, page ${p.page + 1}/${p.totalPages}`;
    } catch (e) {
      if (isMissingRoute(e)) return 'not on this server yet (skipped)';
      throw e;
    }
  }, v => v);

  const desired = crops.slice(0, 3).map(c => c.name);
  const analysis = await check('POST /api/analyses', () => api.analyses.create(farm.id, desired),
    a => `id=${a.id.slice(0, 8)} status=${a.status} crops=${desired.join(',')}`);

  const pay = await check('POST /api/analyses/{id}/pay', () => api.analyses.pay(analysis.id),
    s => `${s.amountFcfa} FCFA ref=${s.orangeTxnRef}`);
  const mock = parseMockCheckout(pay.paymentUrl);
  if (!mock) throw new Error(`not a mock checkout URL: ${pay.paymentUrl}`);

  await check('mock checkout: webhook PAID', () => api.payments.mockWebhook(mock.ref, 'PAID'), () => mock.ref);

  const done = await check('poll until DONE', async () => {
    const t0 = Date.now();
    let last = '';
    while (Date.now() - t0 < POLL_TIMEOUT_MS) {
      const d = await api.analyses.get(analysis.id);
      if (d.status !== last) { console.log(`   … ${d.status} (payment ${d.paymentStatus})`); last = d.status; }
      if (d.status === 'DONE' || d.status === 'FAILED') return d;
      await sleep(3000);
    }
    throw new Error('timed out');
  }, d => `status=${d.status}`);
  if (done.status !== 'DONE') throw new Error('analysis FAILED');

  await check('results: zones + recommendations', async () => {
    const ring = parseRing(done.farmGeojson);
    const zones = parseZones(done.zonesGeojson, ring);
    const props = parseProperties(done.propertiesJson);
    if (!ring) throw new Error('no farm boundary');
    if (!zones.length) throw new Error('no zones');
    if (!done.recommendations.length) throw new Error('no recommendations');
    const pts = zones.reduce((n, z) => n + z.points.length, 0);
    return `${zones.length} zones (${pts} points inside the boundary), ${Object.keys(props ?? {}).length} zone property sets, ` +
      `${done.recommendations.length} recos, top=${done.recommendations[0].crop} ${(done.recommendations[0].score * 100).toFixed(0)}%`;
  }, v => v);

  await check('report PDF download', async () => {
    let url: string, how: string;
    try {
      url = (await api.analyses.reportLink(analysis.id)).url;
      how = 'GET /report-url';
    } catch (e) {
      if (!isMissingRoute(e)) throw e;
      // Older backend: read the 302 Location ourselves.
      const r = await fetch(api.analyses.reportUrl(analysis.id), { headers: await api.authHeaders(), redirect: 'manual' });
      if (r.status !== 302) throw new Error(`report endpoint answered ${r.status}`);
      url = r.headers.get('location')!;
      how = 'legacy 302 /report';
    }
    const res = await fetch(url); // no Authorization header on the presigned URL
    if (!res.ok) throw new Error(`presigned GET ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.subarray(0, 4).toString() !== '%PDF') throw new Error('not a PDF');
    const file = join(OUT, `report-${analysis.id.slice(0, 8)}.pdf`);
    writeFileSync(file, buf);
    return `${how}, ${buf.length} bytes → ${file}`;
  }, v => v);

  await check('GET /api/analyses (paged) lists it as DONE', async () => {
    const p = await api.analyses.list({ page: 0, size: 10 });
    const row = p.items.find(a => a.id === analysis.id);
    if (!row) throw new Error('missing');
    return `status=${row.status}, ${p.totalElements} total`;
  }, v => v);

  if (pair.refreshToken) {
    await check('refresh rotates the session', async () => {
      if (!(await session.refresh())) throw new Error('refresh failed');
      await api.auth.me();
      return 'ok';
    }, v => v);
    await check('sign out revokes the refresh token', async () => {
      const store = memorySecretStore();
      const s2 = new Session(store);
      s2.attach(api);
      await s2.start(await api.auth.token(EMAIL, PASSWORD));
      const rt = await store.get();
      await s2.signOut();
      try { await api.auth.refresh(rt!); } catch (e) {
        if (e instanceof ApiError && e.status === 401) return 'replayed token → 401';
        throw e;
      }
      throw new Error('revoked token still refreshes');
    }, v => v);
  }

  console.log(`\n${results.filter(r => r.ok).length}/${results.length} checks passed`);
}

main().catch(() => {
  console.log(`\nFAILED — ${results.filter(r => r.ok).length}/${results.length} checks passed`);
  process.exit(1);
});
