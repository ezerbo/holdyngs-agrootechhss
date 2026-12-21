import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import FarmEditor, { type FarmDraft } from '../src/components/FarmEditor';
import AnalysisDetailScreen from '../src/screens/AnalysisDetailScreen';
import DashboardScreen from '../src/screens/DashboardScreen';
import MockCheckoutScreen from '../src/screens/MockCheckoutScreen';
import NewAnalysisScreen from '../src/screens/NewAnalysisScreen';
import { createMemoryStore } from '../src/lib/localStore';
import { renderApp, router, setParams } from './helpers/renderApp';

// Capture what the screens hand to the map so tests can "tap" it.
const mockMap: { props: any } = { props: null };
jest.mock('../src/map/FieldMap', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (p: any) => { mockMap.props = p; return R.createElement(View, { testID: p.testID ?? 'map' }); } };
});

const location = () => (require('expo-location') as any).__state as { watchCb: null | ((l: any) => void) };
const lat0 = 12.3714, lng0 = -1.5197;
const corners = [[0, 0], [0, 0.0008], [0.0006, 0.0008], [0.0006, 0]].map(([a, b]) => ({ lat: lat0 + a, lng: lng0 + b }));

beforeEach(() => { jest.clearAllMocks(); mockMap.props = null; setParams({}); });

describe('FarmEditor', () => {
  it('outlines a field by tapping the map, drags a vertex, undoes', async () => {
    const drafts: FarmDraft[] = [];
    await renderApp(<FarmEditor onChange={d => drafts.push(d)} />);
    await waitFor(() => expect(mockMap.props?.flyTo).toMatchObject({ lat: lat0, lng: lng0 })); // centred on GPS
    await fireEvent.changeText(screen.getByTestId('farm-name'), 'Parcelle nord');
    for (const c of corners) await act(async () => mockMap.props.onTap(c));
    await waitFor(() => expect(drafts.at(-1)?.check.ok).toBe(true));
    const last = drafts.at(-1)!;
    expect(last).toMatchObject({ name: 'Parcelle nord', source: 'MAP' });
    expect(last.check.ok && last.check.ring).toHaveLength(5);
    expect(screen.getByTestId('draw-status').props.children).toMatch(/ha \(estimation/);

    // Drag vertex 3 across the field: the outline now crosses itself.
    await act(async () => mockMap.props.onMove(2, { lat: lat0 - 0.0006, lng: lng0 + 0.0008 }));
    expect(await screen.findByTestId('polygon-error')).toBeTruthy();
    expect(drafts.at(-1)?.check).toEqual({ ok: false, reason: 'selfIntersects' });

    await fireEvent.press(screen.getByTestId('undo'));
    await waitFor(() => expect(mockMap.props.points).toHaveLength(3));
  });

  it('records a GPS walk, keeps the screen awake, ignores bad fixes and persists each point', async () => {
    const drafts: FarmDraft[] = [];
    const { local } = await renderApp(<FarmEditor onChange={d => drafts.push(d)} draftKey="t" />);
    await fireEvent.changeText(screen.getByTestId('farm-name'), 'Relevé');
    await fireEvent.press(screen.getByTestId('mode-gps'));
    await fireEvent.press(screen.getByTestId('walk-start'));
    await waitFor(() => expect(location().watchCb).toBeTruthy());
    expect((require('expo-keep-awake') as any).activateKeepAwakeAsync).toHaveBeenCalledWith('gps-walk');

    const send = (lat: number, lng: number, accuracy = 4) =>
      act(async () => location().watchCb!({ coords: { latitude: lat, longitude: lng, accuracy }, timestamp: Date.now() }));
    for (let c = 0; c < 4; c++) {
      const a = corners[c], b = corners[(c + 1) % 4];
      for (let i = 0; i < 5; i++) await send(a.lat + ((b.lat - a.lat) * i) / 5, a.lng + ((b.lng - a.lng) * i) / 5);
    }
    await send(lat0 + 0.01, lng0, 60); // inaccurate: ignored
    expect(screen.getByText('1 position(s) imprécise(s) ignorée(s)')).toBeTruthy();
    await waitFor(async () => expect((await local.loadFixes('walk:t')).length).toBe(20));

    await fireEvent.press(screen.getByTestId('walk-finish'));
    await waitFor(() => expect(drafts.at(-1)?.check.ok).toBe(true));
    expect(drafts.at(-1)).toMatchObject({ source: 'GPS_WALK', name: 'Relevé' });
    expect(drafts.at(-1)!.points.length).toBeLessThanOrEqual(6); // simplified to the corners
    expect((require('expo-keep-awake') as any).deactivateKeepAwake).toHaveBeenCalledWith('gps-walk');
  });

  it('restores an interrupted walk from the device', async () => {
    // A previous session crashed mid-walk: its fixes and draft are still in the local store.
    const local = createMemoryStore();
    for (const c of corners) await local.appendFix('walk:r', { ...c, accuracy: 4, timestamp: 1 });
    await local.setDraft('draft:r', { name: 'Avant crash', mode: 'gps', points: [] });
    const drafts: FarmDraft[] = [];
    await renderApp(<FarmEditor onChange={d => drafts.push(d)} draftKey="r" />, { local });
    expect(await screen.findByText('Relevé précédent restauré (4 points).')).toBeTruthy();
    expect(screen.getByTestId('farm-name').props.value).toBe('Avant crash');
    expect(screen.getByTestId('walk-resume')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('walk-finish'));
    await waitFor(() => expect(drafts.at(-1)?.check.ok).toBe(true));
  });
});

describe('NewAnalysisScreen', () => {
  it('runs field → crops → payment and opens the mock checkout', async () => {
    setParams({ farmId: 'farm-1', farmName: 'Champ A', areaHa: '1.25' });
    const { srv } = await renderApp(<NewAnalysisScreen />, {
      routes: {
        'GET /api/farms': () => ({ body: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } }),
        'GET /api/crops': () => ({ body: [{ name: 'Maize', category: 'CEREAL' }, { name: 'Cowpea', category: 'LEGUME' }] }),
        'GET /api/pricing/current': () => ({ body: { amountFcfa: 45000, currency: 'XOF' } }),
        'POST /api/analyses': () => ({ body: { id: 'an-1', farmName: 'Champ A', areaHa: 1.25, status: 'AWAITING_PAYMENT' } }),
        'POST /api/analyses/an-1/pay': () => ({ body: { paymentUrl: 'http://localhost:3000/fr/pay/mock?ref=OM-1&analysis=an-1&amount=45000', orangeTxnRef: 'OM-1', amountFcfa: 45000 } }),
      },
    });
    expect(screen.getByTestId('chosen-farm')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('to-crops'));
    await fireEvent.press(await screen.findByTestId('crop-Maize'));
    expect(screen.getByText(/Maïs/)).toBeTruthy(); // localised name
    expect(screen.getByText('Légumineuses')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('to-payment'));
    expect(await screen.findByText('45 000 FCFA'.replace(' ', '\u202f')).catch(() => screen.getByText(/45.000 FCFA/))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(router().push).toHaveBeenCalledWith({
      pathname: '/pay/mock', params: { ref: 'OM-1', analysis: 'an-1', amount: '45000' },
    }));
    expect(srv.calls.find(c => c.path === '/api/analyses')?.body).toEqual({ farmId: 'farm-1', desiredCrops: ['Maize'] });
    expect(srv.calls.filter(c => c.path === '/api/farms' && c.method === 'POST')).toHaveLength(0);
  });

  it('blocks payment until the email is confirmed', async () => {
    setParams({ farmId: 'farm-1', farmName: 'Champ A', areaHa: '1' });
    await renderApp(<NewAnalysisScreen />, { me: { emailVerified: false } });
    await fireEvent.press(screen.getByTestId('to-crops'));
    await fireEvent.press(screen.getByTestId('to-payment'));
    expect(screen.getByTestId('verify-banner')).toBeTruthy();
    expect(screen.getByTestId('pay').props.accessibilityState.disabled).toBe(true);
  });

  it('does not create the farm twice when the analysis call fails and is retried', async () => {
    let analysisAttempts = 0;
    const { srv } = await renderApp(<NewAnalysisScreen />, {
      routes: {
        'GET /api/farms': () => ({ body: [] }),
        'POST /api/farms': () => ({ body: { id: 'f-new', name: 'Neuve', areaHa: 0.48, source: 'MAP' } }),
        'POST /api/analyses': () => (++analysisAttempts === 1 ? { status: 503, body: { message: 'Service Unavailable' } } : { body: { id: 'an-2', status: 'AWAITING_PAYMENT' } }),
        'POST /api/analyses/an-2/pay': () => ({ body: { paymentUrl: 'http://x/fr/pay/mock?ref=OM-2&analysis=an-2&amount=1', orangeTxnRef: 'OM-2', amountFcfa: 1 } }),
      },
    });
    await fireEvent.changeText(screen.getByTestId('farm-name'), 'Neuve');
    for (const c of corners) await act(async () => mockMap.props.onTap(c));
    await fireEvent.press(screen.getByTestId('to-crops'));
    await fireEvent.press(screen.getByTestId('to-payment'));
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('pay-error')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(router().push).toHaveBeenCalled());
    expect(srv.calls.filter(c => c.method === 'POST' && c.path === '/api/farms')).toHaveLength(1);
    const farmBody = srv.calls.find(c => c.method === 'POST' && c.path === '/api/farms')!.body;
    expect(farmBody).toMatchObject({ name: 'Neuve', source: 'MAP' });
    expect(farmBody.ring).toHaveLength(5);
  });
});

const done = {
  id: 'an-9', status: 'DONE', farmName: 'Champ A', areaHa: 1.2, requestedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:05:00Z',
  farmGeojson: JSON.stringify({ type: 'Polygon', coordinates: [[[lng0, lat0], [lng0 + 0.001, lat0], [lng0 + 0.001, lat0 + 0.001], [lng0, lat0]]] }),
  zonesGeojson: JSON.stringify({ features: [{ properties: { zone: 'A' }, geometry: { coordinates: [[lng0 + 0.0007, lat0 + 0.0002]] } }] }),
  propertiesJson: JSON.stringify({ A: { areaHa: 1.2, elements: { ph: { value: 6.4, rating: 'GOOD' }, nitrogen: { value: 0.08, unit: '%', rating: 'LOW' } } } }),
  modelR2: 0.71, modelRmse: 0.12,
  recommendations: [
    { crop: 'Sorghum', category: 'CEREAL', score: 0.82, verdict: 'RECOMMENDED', rationale: 'pH ok', rank: 1, isDesired: false },
    { crop: 'Maize', category: 'CEREAL', score: 0.55, verdict: 'POSSIBLE_WITH_AMENDMENTS', rationale: 'Low N', rank: 2, isDesired: true },
  ],
  reportUrl: 'reports/an-9.pdf', amountFcfa: 45000, paymentStatus: 'PAID', orangeTxnRef: 'OM-9',
};

describe('AnalysisDetailScreen', () => {
  it('shows the zone map, soil table, recommendations and the report button', async () => {
    setParams({ id: 'an-9' });
    await renderApp(<AnalysisDetailScreen />, { routes: { 'GET /api/analyses/an-9': () => ({ body: done }) } });
    expect(await screen.findByTestId('zones')).toBeTruthy();
    expect(mockMap.props.mode).toBe('view');
    expect(mockMap.props.boundary).toHaveLength(4);
    expect(mockMap.props.zones[0].points).toHaveLength(1);
    expect(screen.getByText('Bon')).toBeTruthy();
    expect(screen.getByText('Faible')).toBeTruthy();
    expect(screen.getByText('1. Sorgho')).toBeTruthy();
    expect(screen.getByText('Amendements')).toBeTruthy();
    expect(screen.getByText(/R² = 0.710/)).toBeTruthy();
    expect(screen.getByTestId('report')).toBeTruthy();
  });

  it('polls while the analysis is processing', async () => {
    jest.useFakeTimers();
    setParams({ id: 'an-9' });
    let n = 0;
    await renderApp(<AnalysisDetailScreen />, {
      routes: { 'GET /api/analyses/an-9': () => ({ body: ++n < 3 ? { ...done, status: 'RUNNING', recommendations: [] } : done }) },
    });
    expect(await screen.findByTestId('processing')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(6100); });
    await act(async () => { jest.advanceTimersByTime(6100); });
    expect(await screen.findByTestId('zones')).toBeTruthy();
    jest.useRealTimers();
  });

  it('shows FAILED with a reference', async () => {
    setParams({ id: 'an-9' });
    await renderApp(<AnalysisDetailScreen />, { routes: { 'GET /api/analyses/an-9': () => ({ body: { ...done, status: 'FAILED' } }) } });
    expect(await screen.findByTestId('failed')).toBeTruthy();
    expect(screen.getByText('Référence : OM-9')).toBeTruthy();
  });

  it('starts one checkout and reuses it instead of calling /pay again', async () => {
    setParams({ id: 'an-9' });
    const { srv } = await renderApp(<AnalysisDetailScreen />, {
      routes: {
        'GET /api/analyses/an-9': () => ({ body: { ...done, status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING', recommendations: [] } }),
        'POST /api/analyses/an-9/pay': () => ({ body: { paymentUrl: 'http://x/fr/pay/mock?ref=OM-9&analysis=an-9&amount=45000', orangeTxnRef: 'OM-9', amountFcfa: 45000 } }),
      },
    });
    await fireEvent.press(await screen.findByTestId('detail-pay'));
    await waitFor(() => expect(router().push).toHaveBeenCalledTimes(1));
    await fireEvent.press(await screen.findByTestId('resume-pay'));
    await waitFor(() => expect(router().push).toHaveBeenCalledTimes(2));
    expect(srv.calls.filter(c => c.path === '/api/analyses/an-9/pay')).toHaveLength(1);
    expect(screen.getByTestId('waiting-webhook')).toBeTruthy();
  });
});

describe('DashboardScreen', () => {
  it('lists analyses with translated statuses, including FAILED, and pages', async () => {
    const row = (id: string, status: string) => ({ id, farmName: `Champ ${id}`, areaHa: 1, status, requestedAt: '2026-12-01T10:00:00Z', paymentStatus: 'PAID' });
    await renderApp(<DashboardScreen />, {
      routes: {
        'GET /api/analyses?page=0&size=20': () => ({ body: { items: [row('a', 'DONE'), row('b', 'FAILED')], page: 0, size: 20, totalElements: 3, totalPages: 2 } }),
        'GET /api/analyses?page=1&size=20': () => ({ body: { items: [row('c', 'AWAITING_PAYMENT')], page: 1, size: 20, totalElements: 3, totalPages: 2 } }),
      },
    });
    expect(await screen.findByText('Terminé')).toBeTruthy();
    expect(screen.getByText('Échoué')).toBeTruthy();
    expect(screen.getByText('Mes analyses (03)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('load-more'));
    expect(await screen.findByText('À payer')).toBeTruthy();
    expect(screen.queryByTestId('load-more')).toBeNull();
    await fireEvent.press(screen.getByTestId('open-a'));
    expect(router().push).toHaveBeenCalledWith('/analyses/a');
  });
});

describe('MockCheckoutScreen', () => {
  it('posts the PAID webhook like the web /pay/mock page', async () => {
    setParams({ ref: 'OM-7', analysis: 'an-7', amount: '45000' });
    const { srv } = await renderApp(<MockCheckoutScreen />, { routes: { 'POST /api/webhooks/orange-money': () => ({ status: 200 }) } });
    await fireEvent.press(screen.getByTestId('mock-confirm'));
    expect(await screen.findByTestId('mock-result')).toBeTruthy();
    expect(srv.calls.find(c => c.path === '/api/webhooks/orange-money')?.body).toEqual({ orangeTxnRef: 'OM-7', status: 'PAID' });
    await fireEvent.press(screen.getByTestId('mock-track'));
    expect(router().replace).toHaveBeenCalledWith('/analyses/an-7');
  });
});
