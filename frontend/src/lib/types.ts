export type AuthResponse = {
  accessToken: string; role: string; email: string; emailVerified: boolean;
};
export type MeResponse = {
  email: string; role: string; emailVerified: boolean; name: string | null; preferredLocale: string | null;
};

/** One page of a list endpoint; `page` is zero-based, `totalElements` counts every row. */
export type Page<T> = {
  items: T[]; page: number; size: number; totalElements: number; totalPages: number;
};
export type PageParams = { page?: number; size?: number };
export type FarmView = { id: string; name: string; areaHa: number; source: string };
export type AnalysisSummary = {
  id: string; farmName: string; areaHa: number;
  status: string; requestedAt: string; paymentStatus: string;
};
export type RecoView = {
  crop: string; category: string; score: number;
  verdict: string; rationale: string; rank: number; isDesired: boolean;
};
export type AnalysisDetail = {
  id: string; status: string; farmName: string; areaHa: number;
  requestedAt: string; completedAt: string;
  farmGeojson: string;
  zonesGeojson: string; propertiesJson: string;
  modelR2: number; modelRmse: number;
  recommendations: RecoView[]; reportUrl: string;
  amountFcfa: number; paymentStatus: string; orangeTxnRef: string;
};
export type PriceView = {
  amountFcfa: number; currency: string; note: string; setBy: string; effectiveFrom: string;
};
export type PaySessionResponse = {
  paymentUrl: string; orangeTxnRef: string; amountFcfa: number;
};
export type ThresholdView = {
  id: string; element: string; unit: string; lowMax: number; acceptableMax: number;
  direction: string; optimalMin: number | null; optimalMax: number | null;
};
export type CropView = {
  id: string; name: string; category: string;
  phMin: number; phMax: number; water: string;
  tempMinC: number | null; tempMaxC: number | null;
};
export type CropUpsert = Omit<CropView, 'id'>;
export type CustomerView = {
  id: string; name: string; email: string; phone: string; analyses: number; createdAt: string;
};
