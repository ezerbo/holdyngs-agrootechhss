import type {
  AuthResponse, MeResponse, FarmView, AnalysisSummary,
  AnalysisDetail, PriceView, PaySessionResponse,
  ThresholdView, CropView, CropUpsert, CustomerView, Page, PageParams
} from './types';

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:8080';
const BASE = API_BASE;

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    // ApiExceptionHandler sends {status, error, message}: show the curated message.
    let msg = body;
    try { msg = JSON.parse(body).message || body; } catch { /* not JSON */ }
    throw new Error(msg || res.statusText);
  }
  // Void endpoints (e.g. DELETE) answer 200 with an empty body, not just 204.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const authApi = {
  login: (email: string, password: string) =>
    req<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (data: { name: string; email: string; password: string; phone: string; preferredLocale?: string }) =>
    req<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  me: () => req<MeResponse>('/api/auth/me'),
  updateMe: (body: { preferredLocale: string }) =>
    req<MeResponse>('/api/auth/me', { method: 'PATCH', body: JSON.stringify(body) }),
  logout: () => req<void>('/api/auth/logout', { method: 'POST' }),
  verifyEmail: (token: string) =>
    req<MeResponse>('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) }),
  resendVerification: (email: string) =>
    req<void>('/api/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) }),
  forgotPassword: (email: string) =>
    req<void>('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (token: string, password: string) =>
    req<void>('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }),
};

const query = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const farmsApi = {
  list: (p: PageParams = {}) => req<Page<FarmView>>(`/api/farms${query(p)}`),
  create: (data: { name: string; source: string; ring: number[][]; areaHa: number }) =>
    req<FarmView>('/api/farms', { method: 'POST', body: JSON.stringify(data) })
};

export const analysesApi = {
  list: (p: PageParams = {}) => req<Page<AnalysisSummary>>(`/api/analyses${query(p)}`),
  get:  (id: string) => req<AnalysisDetail>(`/api/analyses/${id}`),
  create: (farmId: string, desiredCrops: string[]) =>
    req<AnalysisSummary>('/api/analyses', { method: 'POST', body: JSON.stringify({ farmId, desiredCrops }) }),
  pay: (id: string) =>
    req<PaySessionResponse>(`/api/analyses/${id}/pay`, { method: 'POST' }),
  /** Plain link (not fetch): the browser follows the 302 to S3, or to the error page. */
  reportHref: (id: string, locale: string) => `${BASE}/api/analyses/${id}/report?lang=${locale}`
};

export const cropsApi = {
  /** Public catalogue for the crop picker. */
  list: () => req<CropView[]>('/api/crops')
};

export const pricingApi = {
  current: () => req<PriceView>('/api/pricing/current')
};

export const adminApi = {
  analyses: (filters: { from?: string; to?: string; email?: string; status?: string } & PageParams = {}) =>
    req<Page<AnalysisSummary>>(`/api/admin/analyses${query(filters)}`),
  analysis: (id: string) => req<AnalysisDetail>(`/api/admin/analyses/${id}`),
  customers: (p: { q?: string } & PageParams = {}) =>
    req<Page<CustomerView>>(`/api/admin/customers${query(p)}`),

  thresholds: (p: PageParams = {}) => req<Page<ThresholdView>>(`/api/admin/thresholds${query(p)}`),
  updateThreshold: (id: string, body: {
    lowMax: number; acceptableMax: number; direction: string;
    optimalMin: number | null; optimalMax: number | null;
  }) => req<ThresholdView>(`/api/admin/thresholds/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  crops: (p: PageParams = {}) => req<Page<CropView>>(`/api/admin/crops${query(p)}`),
  createCrop: (body: CropUpsert) =>
    req<CropView>('/api/admin/crops', { method: 'POST', body: JSON.stringify(body) }),
  updateCrop: (id: string, body: CropUpsert) =>
    req<CropView>(`/api/admin/crops/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCrop: (id: string) => req<void>(`/api/admin/crops/${id}`, { method: 'DELETE' }),

  pricingHistory: (p: PageParams = {}) => req<Page<PriceView>>(`/api/admin/pricing${query(p)}`),
  setPrice: (amountFcfa: number, note: string) =>
    req<PriceView>('/api/admin/pricing', { method: 'POST', body: JSON.stringify({ amountFcfa, note }) })
};
