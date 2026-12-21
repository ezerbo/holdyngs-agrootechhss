/**
 * Typed client for the HAGROTECHHS REST API.
 *
 * Framework-free on purpose (no React Native imports): the app, the Jest tests and the
 * Node integration script (scripts/integration.ts) all drive the real API through this
 * same code.
 *
 * Auth: a bearer access token (15 min) plus a rotating refresh token from the cookieless
 * `/api/auth/token` endpoint. Requests use `credentials: 'omit'` so the native cookie jar
 * never holds the web's `hss_token` cookie (which would survive an in-app logout).
 */
import { normalizePage, pageQuery } from './paging';
import type {
  AnalysisDetail, AnalysisSummary, AuthResponse, CropView, FarmRequest, FarmView, MeResponse,
  Page, PageParams, PaySessionResponse, PriceView, RegisterRequest, ReportLink, TokenPair,
} from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown,
    /** Machine-readable `code` from the error body, when the server sends one. */
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Route missing on this server version (older backend) — callers may fall back. */
export const isMissingRoute = (e: unknown) => {
  if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 405) || e.code) return false;
  // Spring's default error body ({timestamp,status,error,path}) means no handler matched;
  // our own 404s (ApiExceptionHandler) carry a curated `message` instead.
  const b = e.body as Record<string, unknown> | undefined;
  return !b || typeof b !== 'object' || ('path' in b && !b.message);
};

/**
 * An unknown public route on an older backend falls through to "authenticated" and gets
 * Spring Security's bare 401 (no body). A real credential failure carries a JSON message.
 */
const isUnknownPublicRoute = (e: unknown) =>
  isMissingRoute(e) || (e instanceof ApiError && e.status === 401 && (e.body === undefined || e.body === ''));

export type ApiClientOptions = {
  baseUrl: string;
  getToken: () => string | null | undefined | Promise<string | null | undefined>;
  /**
   * Called once when an authenticated call gets 401. Resolve `true` if a fresh access token
   * is now available: the request is then replayed once. A 401 is raised by the auth filter
   * before any controller runs, so replaying even a POST cannot create a duplicate.
   */
  refresh?: () => Promise<boolean>;
  /** Called when a 401 could not be recovered (session over: send the user to login). */
  onUnauthorized?: () => void;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

type ReqInit = { method?: string; body?: unknown; auth?: boolean };

export function createApiClient(opts: ApiClientOptions) {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const doFetch = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 20000;

  async function authHeaders(): Promise<Record<string, string>> {
    const token = await opts.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function send(path: string, init: ReqInit, auth: boolean): Promise<{ res: Response; body: unknown }> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init.body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) Object.assign(headers, await authHeaders());

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method: init.method ?? 'GET',
        headers,
        credentials: 'omit',
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller?.signal,
      });
    } catch (e) {
      throw new ApiError(0, e instanceof Error && e.name === 'AbortError' ? 'timeout' : 'network');
    } finally {
      if (timer) clearTimeout(timer);
    }
    const text = await res.text().catch(() => '');
    let body: unknown = undefined;
    if (text) {
      try { body = JSON.parse(text); } catch { body = text; }
    }
    return { res, body };
  }

  async function req<T>(path: string, init: ReqInit = {}): Promise<T> {
    const auth = init.auth !== false;
    let { res, body } = await send(path, init, auth);
    if (res.status === 401 && auth && opts.refresh) {
      if (await opts.refresh().catch(() => false)) ({ res, body } = await send(path, init, auth));
    }
    if (!res.ok) {
      if (res.status === 401 && auth) opts.onUnauthorized?.();
      throw toError(res, body);
    }
    return body as T;
  }

  const legacyPair = (r: AuthResponse): TokenPair => ({ ...r, refreshToken: null, expiresIn: 15 * 60 });

  return {
    baseUrl: base,
    authHeaders,

    auth: {
      /** Cookieless sign-in. Falls back to the cookie login (token from the body) on older servers. */
      token: async (email: string, password: string): Promise<TokenPair> => {
        try {
          return await req<TokenPair>('/api/auth/token', { method: 'POST', body: { email, password }, auth: false });
        } catch (e) {
          if (!isUnknownPublicRoute(e)) throw e;
          return legacyPair(await req<AuthResponse>('/api/auth/login', {
            method: 'POST', body: { email, password }, auth: false,
          }));
        }
      },
      register: async (data: RegisterRequest): Promise<TokenPair> => {
        try {
          return await req<TokenPair>('/api/auth/token/register', { method: 'POST', body: data, auth: false });
        } catch (e) {
          if (!isUnknownPublicRoute(e)) throw e;
          return legacyPair(await req<AuthResponse>('/api/auth/register', { method: 'POST', body: data, auth: false }));
        }
      },
      refresh: (refreshToken: string) =>
        req<TokenPair>('/api/auth/refresh', { method: 'POST', body: { refreshToken }, auth: false }),
      revoke: (refreshToken: string) =>
        req<void>('/api/auth/revoke', { method: 'POST', body: { refreshToken }, auth: false }),
      /** Clears any web cookie a legacy login may have left in the native cookie jar. */
      clearCookies: () => req<void>('/api/auth/logout', { method: 'POST', auth: false }),
      me: () => req<MeResponse>('/api/auth/me'),
      /** The account language drives emails and the PDF report language. */
      updateMe: (patch: { preferredLocale?: string }) =>
        req<MeResponse | undefined>('/api/auth/me', { method: 'PATCH', body: patch }),
      resendVerification: (email: string) =>
        req<void>('/api/auth/resend-verification', { method: 'POST', body: { email }, auth: false }),
      forgotPassword: (email: string) =>
        req<void>('/api/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
    },

    crops: {
      list: () => req<CropView[] | unknown>('/api/crops', { auth: false })
        .then(r => normalizePage<CropView>(r).items),
    },

    farms: {
      list: async (p?: PageParams): Promise<Page<FarmView>> =>
        normalizePage<FarmView>(await req<unknown>(`/api/farms${pageQuery(p)}`)),
      /** Not idempotent: never retried automatically. */
      create: (data: FarmRequest) => req<FarmView>('/api/farms', { method: 'POST', body: data }),
    },

    analyses: {
      list: async (p?: PageParams): Promise<Page<AnalysisSummary>> =>
        normalizePage<AnalysisSummary>(await req<unknown>(`/api/analyses${pageQuery(p)}`)),
      get: (id: string) => req<AnalysisDetail>(`/api/analyses/${encodeURIComponent(id)}`),
      /** Not idempotent: never retried automatically. */
      create: (farmId: string, desiredCrops: string[]) =>
        req<AnalysisSummary>('/api/analyses', { method: 'POST', body: { farmId, desiredCrops } }),
      /**
       * Starts a checkout. Calling it again overwrites the transaction reference, which
       * orphans the first checkout, so the app reuses a session it already holds.
       */
      pay: (id: string) =>
        req<PaySessionResponse>(`/api/analyses/${encodeURIComponent(id)}/pay`, { method: 'POST' }),
      /**
       * Short-lived presigned URL for the PDF. Download it WITHOUT the Authorization header:
       * a second auth mechanism makes S3 reject a presigned request.
       */
      reportLink: (id: string) => req<ReportLink>(`/api/analyses/${encodeURIComponent(id)}/report-url`),
      /** Legacy 302 endpoint (servers without /report-url). */
      reportUrl: (id: string) => `${base}/api/analyses/${encodeURIComponent(id)}/report`,
    },

    pricing: {
      current: () => req<PriceView>('/api/pricing/current', { auth: false }),
    },

    payments: {
      /**
       * Dev only, mirrors the web `/pay/mock` screen: posts the same webhook the Orange
       * Money aggregator would. Works only against a backend with no webhook secret.
       */
      mockWebhook: (orangeTxnRef: string, status: 'PAID' | 'FAILED') =>
        req<void>('/api/webhooks/orange-money', { method: 'POST', body: { orangeTxnRef, status }, auth: false }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

function toError(res: Response, body: unknown): ApiError {
  let message = res.statusText || 'error';
  let code: string | undefined;
  if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>;
    if (typeof o.message === 'string' && o.message) message = o.message;
    else if (typeof o.error === 'string' && o.error) message = o.error;
    if (typeof o.code === 'string') code = o.code;
  } else if (typeof body === 'string' && body && body.length < 300) {
    message = body;
  }
  return new ApiError(res.status, message, body, code);
}
