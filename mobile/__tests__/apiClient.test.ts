import { ApiError, createApiClient, isMissingRoute } from '../src/api/client';
import { fakeServer, pair } from './helpers/fakeServer';

const client = (routes: Parameters<typeof fakeServer>[0], extra: Partial<Parameters<typeof createApiClient>[0]> = {}) => {
  const srv = fakeServer(routes);
  const api = createApiClient({ baseUrl: 'http://api/', getToken: () => 'tok', fetchImpl: srv.fetchImpl, ...extra });
  return { api, srv };
};

describe('api client', () => {
  it('sends the bearer token, JSON body and never cookies', async () => {
    const { api, srv } = client({ 'POST /api/farms': () => ({ body: { id: 'f1', name: 'A', areaHa: 1, source: 'MAP' } }) });
    await api.farms.create({ name: 'A', source: 'MAP', ring: [[0, 0], [1, 0], [1, 1], [0, 0]], areaHa: 1 });
    expect(srv.calls[0].headers.Authorization).toBe('Bearer tok');
    expect(srv.calls[0].headers['Content-Type']).toBe('application/json');
    expect(srv.calls[0].credentials).toBe('omit');
    expect(srv.calls[0].body.source).toBe('MAP');
  });

  it('does not send the token to public endpoints', async () => {
    const { api, srv } = client({ 'GET /api/pricing/current': () => ({ body: { amountFcfa: 45000 } }) });
    await api.pricing.current();
    expect(srv.calls[0].headers.Authorization).toBeUndefined();
  });

  it('surfaces the server message, status and code', async () => {
    const { api } = client({
      'POST /api/analyses/a1/pay': () => ({ status: 403, body: { status: 403, error: 'Forbidden', message: 'Confirm your email address before launching an analysis', code: 'EMAIL_UNVERIFIED' } }),
    });
    const err = await api.analyses.pay('a1').catch(e => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(403);
    expect(err.message).toMatch(/Confirm your email/);
    expect(err.code).toBe('EMAIL_UNVERIFIED');
  });

  it('maps network failures to status 0', async () => {
    const api = createApiClient({ baseUrl: 'http://api', getToken: () => null, fetchImpl: (async () => { throw new TypeError('Network request failed'); }) as any });
    const err = await api.pricing.current().catch(e => e);
    expect(err.status).toBe(0);
    expect(err.message).toBe('network');
  });

  it('refreshes once on 401 and replays the request', async () => {
    let token = 'old';
    const { api, srv } = client({
      'GET /api/auth/me': ({ headers }) => (headers.Authorization === 'Bearer new' ? { body: { email: 'x' } } : { status: 401 }),
    }, { getToken: () => token, refresh: async () => { token = 'new'; return true; } });
    await expect(api.auth.me()).resolves.toEqual({ email: 'x' });
    expect(srv.calls).toHaveLength(2);
  });

  it('reports an unrecoverable 401 to onUnauthorized', async () => {
    const lost = jest.fn();
    const { api } = client({ 'GET /api/auth/me': () => ({ status: 401 }) }, { refresh: async () => false, onUnauthorized: lost });
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('signs in on the cookieless endpoint', async () => {
    const { api, srv } = client({ 'POST /api/auth/token': () => ({ body: pair() }) });
    const p = await api.auth.token('awa@example.com', 'secret123');
    expect(p.refreshToken).toBe('refresh-1');
    expect(srv.calls.map(c => c.path)).toEqual(['/api/auth/token']);
  });

  it('falls back to /api/auth/login on a backend without the token endpoint (bare 401)', async () => {
    const { api, srv } = client({
      'POST /api/auth/token': () => ({ status: 401 }),
      'POST /api/auth/login': () => ({ body: { accessToken: 'a', role: 'CUSTOMER', email: 'e', emailVerified: true } }),
    });
    const p = await api.auth.token('e', 'p');
    expect(p).toMatchObject({ accessToken: 'a', refreshToken: null });
    expect(srv.calls.map(c => c.path)).toEqual(['/api/auth/token', '/api/auth/login']);
  });

  it('does not fall back on a real credential failure', async () => {
    const { api, srv } = client({ 'POST /api/auth/token': () => ({ status: 401, body: { status: 401, message: 'Invalid credentials' } }) });
    await expect(api.auth.token('e', 'bad')).rejects.toMatchObject({ status: 401 });
    expect(srv.calls).toHaveLength(1);
  });

  it('normalises paged lists and passes page/size', async () => {
    const { api, srv } = client({
      'GET /api/analyses': () => ({ body: { items: [{ id: 'a' }], page: 1, size: 1, totalElements: 3, totalPages: 3 } }),
    });
    const p = await api.analyses.list({ page: 1, size: 1 });
    expect(srv.calls[0].path).toBe('/api/analyses?page=1&size=1');
    expect(p).toEqual({ items: [{ id: 'a' }], page: 1, size: 1, totalElements: 3, totalPages: 3 });
  });

  it('accepts a bare-array crop catalogue', async () => {
    const { api } = client({ 'GET /api/crops': () => ({ body: [{ name: 'Maize', category: 'CEREAL' }] }) });
    await expect(api.crops.list()).resolves.toEqual([{ name: 'Maize', category: 'CEREAL' }]);
  });

  it('tells a missing route from a curated 404', () => {
    expect(isMissingRoute(new ApiError(404, 'Not Found', { status: 404, error: 'Not Found', path: '/x' }))).toBe(true);
    expect(isMissingRoute(new ApiError(404, 'No report', { status: 404, message: 'No report has been generated' }))).toBe(false);
    expect(isMissingRoute(new ApiError(404, 'x', { path: '/x' }, 'REPORT_MISSING'))).toBe(false);
  });

  it('posts the mock webhook exactly like the web /pay/mock page', async () => {
    const { api, srv } = client({ 'POST /api/webhooks/orange-money': () => ({ status: 200 }) });
    await api.payments.mockWebhook('OM-1', 'PAID');
    expect(srv.calls[0].body).toEqual({ orangeTxnRef: 'OM-1', status: 'PAID' });
    expect(srv.calls[0].headers.Authorization).toBeUndefined();
  });
});
