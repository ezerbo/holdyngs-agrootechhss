import type { ApiClient } from '../api/client';
import type { TokenPair } from '../api/types';

/** Where the refresh token lives (expo-secure-store in the app, memory in tests). */
export type SecretStore = {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  clear(): Promise<void>;
};

export type SessionInfo = { email: string; role: string; emailVerified: boolean };

/**
 * Holds the native session. The access token stays in memory only; the refresh token is
 * persisted in the secure store so the app can resume after a restart. Framework-free.
 */
export class Session {
  private access: string | null = null;
  private accessExpiresAt = 0;
  private inflight: Promise<boolean> | null = null;
  private api: ApiClient | null = null;
  info: SessionInfo | null = null;

  constructor(private readonly store: SecretStore, private readonly now: () => number = Date.now) {}

  attach(api: ApiClient) {
    this.api = api;
  }

  get signedIn() {
    return this.access !== null;
  }

  /** Bearer token for the next request; refreshes a few seconds early when it can. */
  async getToken(): Promise<string | null> {
    if (this.access && this.now() > this.accessExpiresAt - 30_000) await this.refresh();
    return this.access;
  }

  async start(pair: TokenPair) {
    this.apply(pair);
    if (pair.refreshToken) await this.store.set(pair.refreshToken);
    else await this.store.clear(); // legacy server: session lasts until the access token expires
  }

  /** Resume from a stored refresh token (app launch). */
  async restore(): Promise<boolean> {
    if (!(await this.store.get())) return false;
    return this.refresh();
  }

  /**
   * Single-flight: concurrent callers share one rotation. Two parallel refreshes with the
   * same token would look like token theft to the server and revoke the whole session.
   */
  refresh(): Promise<boolean> {
    if (!this.inflight) {
      this.inflight = this.doRefresh().finally(() => { this.inflight = null; });
    }
    return this.inflight;
  }

  private async doRefresh(): Promise<boolean> {
    const rt = await this.store.get();
    if (!rt || !this.api) {
      this.forget();
      return false;
    }
    try {
      const pair = await this.api.auth.refresh(rt);
      await this.start(pair);
      return true;
    } catch (e: any) {
      // Offline: keep the refresh token and try again later. Rejected: the session is over.
      if (e?.status === 0) return false;
      await this.store.clear();
      this.forget();
      return false;
    }
  }

  async signOut() {
    const rt = await this.store.get();
    this.forget();
    await this.store.clear();
    if (this.api) {
      if (rt) await this.api.auth.revoke(rt).catch(() => undefined);
      await this.api.auth.clearCookies().catch(() => undefined);
    }
  }

  private apply(pair: TokenPair) {
    this.access = pair.accessToken;
    this.accessExpiresAt = this.now() + Math.max(60, pair.expiresIn || 900) * 1000;
    this.info = { email: pair.email, role: pair.role, emailVerified: pair.emailVerified };
  }

  private forget() {
    this.access = null;
    this.accessExpiresAt = 0;
    this.info = null;
  }
}

export function memorySecretStore(initial: string | null = null): SecretStore {
  let v = initial;
  return {
    get: async () => v,
    set: async x => { v = x; },
    clear: async () => { v = null; },
  };
}
