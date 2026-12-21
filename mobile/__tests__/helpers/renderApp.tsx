import { render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../../src/AppContext';
import { memorySecretStore } from '../../src/auth/session';
import { createMemoryStore } from '../../src/lib/localStore';
import { createServices } from '../../src/services';
import { fakeServer, pair, type Handler } from './fakeServer';

export const ME = { email: 'awa@example.com', role: 'CUSTOMER', emailVerified: true, name: 'Awa Ouédraogo' };

/**
 * Renders a screen inside the real AppProvider + services + API client, talking to a fake
 * HTTP server. `signedIn` seeds a refresh token so the provider restores a session.
 */
export async function renderApp(ui: React.ReactElement, opts: {
  routes?: Record<string, Handler>; signedIn?: boolean; local?: ReturnType<typeof createMemoryStore>; me?: Partial<typeof ME>; locale?: 'fr' | 'en';
} = {}) {
  const me = { ...ME, ...opts.me };
  const srv = fakeServer({
    'POST /api/auth/refresh': () => ({ body: pair({ emailVerified: me.emailVerified }) }),
    'GET /api/auth/me': () => ({ body: me }),
    'PATCH /api/auth/me': () => ({ body: me }),
    ...opts.routes,
  });
  const local = opts.local ?? createMemoryStore();
  const services = createServices({
    secret: memorySecretStore(opts.signedIn === false ? null : 'stored-refresh'),
    local,
    prefs: { getLocale: async () => null, setLocale: async () => undefined },
    fetchImpl: srv.fetchImpl,
    baseUrl: 'http://api',
  });
  let ctx: ReturnType<typeof useApp> | null = null;
  const Probe = () => { ctx = useApp(); return null; };
  const utils = await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <AppProvider services={services} initialLocale={opts.locale ?? 'fr'}>
        <Probe />
        {ui}
      </AppProvider>
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(ctx!.status).not.toBe('loading'));
  return { ...utils, srv, services, local, ctx: () => ctx!, screen };
}

export const router = () => (require('expo-router') as any).__router as { push: jest.Mock; replace: jest.Mock; back: jest.Mock };
export const setParams = (p: Record<string, string>) => (require('expo-router') as any).__setParams(p);
