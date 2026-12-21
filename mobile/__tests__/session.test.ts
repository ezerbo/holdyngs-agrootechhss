import { createApiClient } from '../src/api/client';
import { memorySecretStore, Session } from '../src/auth/session';
import { fakeServer, pair } from './helpers/fakeServer';

function setup(routes: Parameters<typeof fakeServer>[0], stored: string | null = 'refresh-0', now = () => 0) {
  const store = memorySecretStore(stored);
  const session = new Session(store, now);
  const srv = fakeServer(routes);
  const api = createApiClient({ baseUrl: 'http://api', fetchImpl: srv.fetchImpl, getToken: () => session.getToken(), refresh: () => session.refresh() });
  session.attach(api);
  return { session, store, srv, api };
}

describe('session', () => {
  it('keeps the refresh token in the secret store and the access token in memory', async () => {
    const { session, store } = setup({}, null);
    await session.start(pair() as any);
    expect(await store.get()).toBe('refresh-1');
    expect(await session.getToken()).toBe('access-1');
  });

  it('restores from the stored refresh token and rotates it', async () => {
    const { session, store, srv } = setup({ 'POST /api/auth/refresh': ({ body }) => ({ body: pair({ accessToken: 'a2', refreshToken: `${body.refreshToken}-next` }) }) });
    expect(await session.restore()).toBe(true);
    expect(await store.get()).toBe('refresh-0-next');
    expect(srv.calls[0].body).toEqual({ refreshToken: 'refresh-0' });
  });

  it('shares one refresh between concurrent callers (no accidental reuse)', async () => {
    let n = 0;
    const { session, srv } = setup({ 'POST /api/auth/refresh': async () => { n++; await new Promise(r => setTimeout(r, 5)); return { body: pair({ refreshToken: `r${n}` }) }; } });
    const results = await Promise.all([session.refresh(), session.refresh(), session.refresh()]);
    expect(results).toEqual([true, true, true]);
    expect(srv.calls).toHaveLength(1);
  });

  it('clears everything when the server rejects the refresh token', async () => {
    const { session, store } = setup({ 'POST /api/auth/refresh': () => ({ status: 401, body: { message: 'Session expired' } }) });
    expect(await session.restore()).toBe(false);
    expect(await store.get()).toBeNull();
    expect(session.signedIn).toBe(false);
  });

  it('keeps the refresh token when offline', async () => {
    const store = memorySecretStore('keep-me');
    const session = new Session(store);
    session.attach(createApiClient({ baseUrl: 'http://api', getToken: () => null, fetchImpl: (async () => { throw new TypeError('offline'); }) as any }));
    expect(await session.restore()).toBe(false);
    expect(await store.get()).toBe('keep-me');
  });

  it('refreshes proactively shortly before the access token expires', async () => {
    let clock = 0;
    const { session, srv } = setup({ 'POST /api/auth/refresh': () => ({ body: pair({ accessToken: 'fresh' }) }) }, null, () => clock);
    await session.start(pair({ expiresIn: 900 }) as any);
    clock = 880_000; // 20 s before expiry
    expect(await session.getToken()).toBe('fresh');
    expect(srv.calls).toHaveLength(1);
  });

  it('signs out: revokes server-side, clears cookies and local state', async () => {
    const { session, store, srv } = setup({ 'POST /api/auth/revoke': () => ({ status: 204 }), 'POST /api/auth/logout': () => ({ status: 200 }) }, null);
    await session.start(pair() as any);
    await session.signOut();
    expect(srv.calls.map(c => `${c.path} ${JSON.stringify(c.body ?? null)}`)).toEqual([
      '/api/auth/revoke {"refreshToken":"refresh-1"}', '/api/auth/logout null',
    ]);
    expect(await store.get()).toBeNull();
    expect(await session.getToken()).toBeNull();
  });
});
