// Mirrors backend/src/main/java/com/holdyngs/agrootechhss/dto/Dtos.java (customer-facing records only).

export type AuthResponse = {
  accessToken: string;
  role: string;
  email: string;
  emailVerified: boolean;
};

/** `name` was added to the backend for the web header menu; older servers omit it. */
export type MeResponse = {
  email: string; role: string; emailVerified: boolean; name?: string; preferredLocale?: string;
};

/** Cookieless native session (POST /api/auth/token). `refreshToken` is null on the legacy fallback. */
export type TokenPair = {
  accessToken: string;
  refreshToken: string | null;
  /** Access token lifetime, seconds. */
  expiresIn: number;
  role: string;
  email: string;
  emailVerified: boolean;
};

/** Public crop catalogue (GET /api/crops). */
export type CropView = {
  id?: string; name: string; category: string;
  phMin?: number; phMax?: number; water?: string;
  tempMinC?: number | null; tempMaxC?: number | null;
};

export type ReportLink = { url: string; expiresAt?: string };

export type RegisterRequest = {
  name: string;
  email: string;
  password: string;
  /** E.164, African country code (validated server-side by PhoneUtil). */
  phone: string;
  preferredLocale?: string;
};

export type FarmSource = 'MAP' | 'GPS_WALK';

export type FarmRequest = {
  name: string;
  source: FarmSource;
  /** Closed ring of [lng, lat] pairs. */
  ring: number[][];
  /** Client estimate only: the server recomputes the area with PostGIS. */
  areaHa: number;
};

export type FarmView = { id: string; name: string; areaHa: number; source: FarmSource | string };

export type AnalysisStatus = 'AWAITING_PAYMENT' | 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';

export type AnalysisSummary = {
  id: string;
  farmName: string;
  areaHa: number;
  status: AnalysisStatus | string;
  requestedAt: string;
  paymentStatus: string;
};

export type RecoView = {
  crop: string;
  category: string;
  score: number;
  verdict: string;
  rationale: string;
  rank: number;
  isDesired: boolean;
};

export type AnalysisDetail = {
  id: string;
  status: AnalysisStatus | string;
  farmName: string;
  areaHa: number;
  requestedAt: string;
  completedAt: string | null;
  farmGeojson: string | null;
  zonesGeojson: string | null;
  propertiesJson: string | null;
  modelR2: number | null;
  modelRmse: number | null;
  recommendations: RecoView[];
  reportUrl: string | null;
  amountFcfa: number;
  paymentStatus: string;
  orangeTxnRef: string | null;
};

export type PriceView = {
  amountFcfa: number;
  currency: string;
  note: string;
  setBy: string;
  effectiveFrom: string;
};

export type PaySessionResponse = { paymentUrl: string; orangeTxnRef: string; amountFcfa: number };

/** Normalised page, whatever shape the server sent (see paging.ts). */
export type Page<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type PageParams = { page?: number; size?: number };
