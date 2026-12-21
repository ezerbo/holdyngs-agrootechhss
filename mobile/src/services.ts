/**
 * Real, device-backed services. Kept out of the React tree so tests can inject fakes
 * through <AppProvider services={...}>.
 */
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { createApiClient, type ApiClient } from './api/client';
import { Session, type SecretStore } from './auth/session';
import { config } from './config';
import { createSqliteStore, type LocalStore } from './lib/localStore';

export type Prefs = { getLocale(): Promise<string | null>; setLocale(l: string): Promise<void> };

export type Services = {
  api: ApiClient;
  session: Session;
  local: LocalStore;
  prefs: Prefs;
  /** Subscribe to "session could not be recovered" (expired refresh token, revoked, ...). */
  onSessionLost(cb: () => void): () => void;
};

function secureKey(key: string): SecretStore {
  return {
    get: () => SecureStore.getItemAsync(key),
    set: v => SecureStore.setItemAsync(key, v),
    clear: () => SecureStore.deleteItemAsync(key),
  };
}

export function createServices(overrides: Partial<Pick<Services, 'local' | 'prefs'>> & {
  secret?: SecretStore; fetchImpl?: typeof fetch; baseUrl?: string;
} = {}): Services {
  const listeners = new Set<() => void>();
  const session = new Session(overrides.secret ?? secureKey('hss.refresh'));
  const api = createApiClient({
    baseUrl: overrides.baseUrl ?? config.apiBase,
    fetchImpl: overrides.fetchImpl,
    getToken: () => session.getToken(),
    refresh: () => session.refresh(),
    onUnauthorized: () => listeners.forEach(l => l()),
  });
  session.attach(api);
  const prefsStore = secureKey('hss.locale');
  return {
    api,
    session,
    local: overrides.local ?? createSqliteStore(() => SQLite.openDatabaseAsync('hagrotechhs.db') as any),
    prefs: overrides.prefs ?? { getLocale: () => prefsStore.get(), setLocale: l => prefsStore.set(l) },
    onSessionLost(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}
