/** A tiny in-memory HTTP server for the client's `fetchImpl`. Records every request. */
export type Handler = (req: { method: string; path: string; body: any; headers: Record<string, string> }) =>
  { status?: number; body?: unknown } | Promise<{ status?: number; body?: unknown }>;

export function fakeServer(routes: Record<string, Handler>) {
  const calls: { method: string; path: string; body: any; headers: Record<string, string>; credentials?: string }[] = [];
  const fetchImpl = (async (url: string, init: any = {}) => {
    const u = new URL(url);
    const method = (init.method ?? 'GET').toUpperCase();
    const path = u.pathname + u.search;
    const body = init.body ? JSON.parse(init.body) : undefined;
    const headers = init.headers ?? {};
    calls.push({ method, path, body, headers, credentials: init.credentials });
    const h = routes[`${method} ${u.pathname}`] ?? routes[`${method} ${path}`];
    const r = h ? await h({ method, path, body, headers }) : { status: 404, body: { status: 404, error: 'Not Found', path: u.pathname } };
    const status = r.status ?? 200;
    const text = r.body === undefined ? '' : JSON.stringify(r.body);
    return {
      ok: status >= 200 && status < 300, status, statusText: String(status),
      text: async () => text,
    } as Response;
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

export const pair = (over: Partial<Record<string, unknown>> = {}) => ({
  accessToken: 'access-1', refreshToken: 'refresh-1', expiresIn: 900,
  role: 'CUSTOMER', email: 'awa@example.com', emailVerified: true, ...over,
});
