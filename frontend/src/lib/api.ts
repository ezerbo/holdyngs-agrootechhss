import type {
  AuthResponse, MeResponse, FarmView, AnalysisSummary,
  AnalysisDetail, PriceView, PaySessionResponse,
  ThresholdView, CropView, CropUpsert, CustomerView
} from './types';

const BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:8080';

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
    const msg = await res.text().catch(() => '');
    throw new Error(msg || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const authApi = {
  login: (email: string, password: string) =>
    req<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (data: { name: string; email: string; password: string; phone: string; preferredLocale?: string }) =>
    req<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  me: () => req<MeResponse>('/api/auth/me'),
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

export const farmsApi = {
  create: (data: { name: string; source: string; ring: number[][]; areaHa: number }) =>
    req<FarmView>('/api/farms', { method: 'POST', body: JSON.stringify(data) })
};

export const analysesApi = {
  list: () => req<AnalysisSummary[]>('/api/analyses'),
  get:  (id: string) => req<AnalysisDetail>(`/api/analyses/${id}`),
  create: (farmId: string, desiredCrops: string[]) =>
    req<AnalysisSummary>('/api/analyses', { method: 'POST', body: JSON.stringify({ farmId, desiredCrops }) }),
  pay: (id: string) =>
    req<PaySessionResponse>(`/api/analyses/${id}/pay`, { method: 'POST' })
};

export const pricingApi = {
  current: () => req<PriceView>('/api/pricing/current')
};

const query = (params: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v) q.set(k, v); });
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const adminApi = {
  analyses: (filters: { from?: string; to?: string; email?: string; status?: string } = {}) =>
    req<AnalysisSummary[]>(`/api/admin/analyses${query(filters)}`),
  analysis: (id: string) => req<AnalysisDetail>(`/api/admin/analyses/${id}`),
  customers: () => req<CustomerView[]>('/api/admin/customers'),

  thresholds: () => req<ThresholdView[]>('/api/admin/thresholds'),
  updateThreshold: (id: string, body: {
    lowMax: number; acceptableMax: number; direction: string;
    optimalMin: number | null; optimalMax: number | null;
  }) => req<ThresholdView>(`/api/admin/thresholds/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  crops: () => req<CropView[]>('/api/admin/crops'),
  createCrop: (body: CropUpsert) =>
    req<CropView>('/api/admin/crops', { method: 'POST', body: JSON.stringify(body) }),
  updateCrop: (id: string, body: CropUpsert) =>
    req<CropView>(`/api/admin/crops/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCrop: (id: string) => req<void>(`/api/admin/crops/${id}`, { method: 'DELETE' }),

  pricingHistory: () => req<PriceView[]>('/api/admin/pricing'),
  setPrice: (amountFcfa: number, note: string) =>
    req<PriceView>('/api/admin/pricing', { method: 'POST', body: JSON.stringify({ amountFcfa, note }) })
};
