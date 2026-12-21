import type { ApiClient } from '../api/client';
import type { PaySessionResponse } from '../api/types';
import type { LocalStore } from './localStore';

/**
 * Payment sessions are kept on the device: calling /pay a second time replaces the
 * transaction reference server-side, so a checkout the farmer already has open (an Orange
 * Money USSD prompt, an SMS) would then be lost. The app reuses its session unless the
 * farmer explicitly asks for a new one. Payments are never retried automatically.
 */
export type StoredSession = PaySessionResponse & { analysisId: string; createdAt: number };

const key = (analysisId: string) => `pay:${analysisId}`;

export const getStoredSession = (local: LocalStore, analysisId: string) =>
  local.getDraft<StoredSession>(key(analysisId)).catch(() => null);

export async function startCheckout(
  api: ApiClient, local: LocalStore, analysisId: string, opts: { forceNew?: boolean } = {},
): Promise<StoredSession> {
  if (!opts.forceNew) {
    const existing = await getStoredSession(local, analysisId);
    if (existing) return existing;
  }
  const s = await api.analyses.pay(analysisId);
  const stored: StoredSession = { ...s, analysisId, createdAt: Date.now() };
  await local.setDraft(key(analysisId), stored).catch(() => undefined);
  return stored;
}

/** Once the analysis has left AWAITING_PAYMENT the session is spent. */
export const forgetSession = (local: LocalStore, analysisId: string) =>
  local.deleteDraft(key(analysisId)).catch(() => undefined);
