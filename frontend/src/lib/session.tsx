'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from './api';
import { isAuthed } from './auth';
import type { MeResponse } from './types';

type SessionState = {
  /** 'loading' until the first /api/auth/me answer; 'anonymous' when signed out. */
  status: 'loading' | 'authenticated' | 'anonymous';
  me: MeResponse | null;
  /** Re-reads /api/auth/me, e.g. right after logging in. */
  refresh: () => Promise<MeResponse | null>;
  /** Forgets the session locally (call after the logout request). */
  clear: () => void;
  /** Patches the cached profile after a successful PATCH /api/auth/me. */
  update: (me: MeResponse) => void;
};

const SessionContext = createContext<SessionState | null>(null);

/**
 * One /api/auth/me per page load, shared by the navbar and the signed-in layouts (which
 * used to call it up to three times per navigation). The ui cookie only says "maybe signed
 * in"; the API is the authority, since the cookie can outlive the JWT.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<SessionState['status']>('loading');
  const [me, setMe] = useState<MeResponse | null>(null);

  const refresh = useCallback(async () => {
    if (!isAuthed()) {
      setMe(null);
      setStatus('anonymous');
      return null;
    }
    try {
      const fresh = await authApi.me();
      setMe(fresh);
      setStatus('authenticated');
      return fresh;
    } catch {
      setMe(null);
      setStatus('anonymous');
      return null;
    }
  }, []);

  const clear = useCallback(() => { setMe(null); setStatus('anonymous'); }, []);
  const update = useCallback((next: MeResponse) => { setMe(next); setStatus('authenticated'); }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const value = useMemo(() => ({ status, me, refresh, clear, update }), [status, me, refresh, clear, update]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}
