import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from './api/client';
import type { MeResponse, RegisterRequest } from './api/types';
import { translate, type Locale, type MessageKey } from './i18n/translate';
import type { Services } from './services';

type Status = 'loading' | 'signedOut' | 'signedIn';

type Ctx = {
  services: Services;
  status: Status;
  me: MeResponse | null;
  locale: Locale;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
  setLocale: (l: Locale) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (data: Omit<RegisterRequest, 'preferredLocale'>) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<MeResponse | null>;
  notice: MessageKey | null;
  clearNotice: () => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside <AppProvider>');
  return c;
}

export function AppProvider({ services, children, initialLocale }: {
  services: Services; children: React.ReactNode; initialLocale?: Locale;
}) {
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<MeResponse | null>(null);
  const [locale, setLocaleState] = useState<Locale>(initialLocale ?? 'fr'); // French first
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const t = useCallback((key: MessageKey, params?: Record<string, string | number>) =>
    translate(locale, key, params), [locale]);

  const loadMe = useCallback(async (): Promise<MeResponse | null> => {
    try {
      const m = await services.api.auth.me();
      setMe(m);
      return m;
    } catch {
      const info = services.session.info;
      return info ? { ...info } : null;
    }
  }, [services]);

  /** The account language drives verification emails and the PDF report: keep it in step. */
  const pushLocale = useCallback((l: Locale) =>
    services.api.auth.updateMe({ preferredLocale: l }).catch(() => undefined), [services]);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!initialLocale) {
        const saved = await services.prefs.getLocale().catch(() => null);
        if (alive && (saved === 'fr' || saved === 'en')) setLocaleState(saved);
      }
      const ok = await services.session.restore().catch(() => false);
      if (!alive) return;
      if (ok) {
        const m = await loadMe();
        if (alive) {
          setMe(m);
          setStatus('signedIn');
        }
      } else {
        setStatus('signedOut');
      }
    })();
    const off = services.onSessionLost(() => {
      if (!services.session.signedIn) {
        setMe(null);
        setStatus('signedOut');
        setNotice('auth.sessionExpired');
      }
    });
    return () => { alive = false; off(); };
  }, [services, loadMe, initialLocale]);

  const login = useCallback(async (email: string, password: string) => {
    const pair = await services.api.auth.token(email.trim().toLowerCase(), password);
    await services.session.start(pair);
    setMe({ email: pair.email, role: pair.role, emailVerified: pair.emailVerified });
    setNotice(null);
    setStatus('signedIn');
    void loadMe();
    void pushLocale(localeRef.current);
  }, [services, loadMe, pushLocale]);

  const register = useCallback(async (data: Omit<RegisterRequest, 'preferredLocale'>) => {
    const pair = await services.api.auth.register({ ...data, email: data.email.trim().toLowerCase(), preferredLocale: localeRef.current });
    await services.session.start(pair);
    setMe({ email: pair.email, role: pair.role, emailVerified: pair.emailVerified, name: data.name });
    setNotice(null);
    setStatus('signedIn');
    void loadMe();
  }, [services, loadMe]);

  const logout = useCallback(async () => {
    await services.session.signOut();
    setMe(null);
    setStatus('signedOut');
  }, [services]);

  const setLocale = useCallback(async (l: Locale) => {
    setLocaleState(l);
    await services.prefs.setLocale(l).catch(() => undefined);
    if (services.session.signedIn) await pushLocale(l);
  }, [services, pushLocale]);

  const value = useMemo<Ctx>(() => ({
    services, status, me, locale, t, setLocale, login, register, logout,
    refreshMe: loadMe, notice, clearNotice: () => setNotice(null),
  }), [services, status, me, locale, t, setLocale, login, register, logout, loadMe, notice]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

/**
 * User-facing text for an error. Server messages are English-only, so the ones the
 * customer can act on are mapped to translated text by context.
 */
export function errorText(
  t: Ctx['t'], e: unknown, context?: 'login' | 'register' | 'pay',
): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return t(e.message === 'timeout' ? 'common.timeout' : 'common.offline');
    if (context === 'login' && e.status === 401) return t('auth.login.invalid');
    if (context === 'register' && e.status === 409) return t('auth.register.exists');
    if (context === 'pay' && e.status === 403) return t('pay.verifyFirst');
    if (context === 'pay' && e.status === 409) return t('pay.alreadyPaid');
    return e.message || t('common.error');
  }
  return t('common.error');
}
