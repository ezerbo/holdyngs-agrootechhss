import { en } from './en';
import { fr, type MessageKey } from './fr';

export type Locale = 'fr' | 'en';
export const LOCALES: Locale[] = ['fr', 'en'];
const DICTS: Record<Locale, Record<MessageKey, string>> = { fr, en };

export function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  const s = DICTS[locale][key] ?? fr[key] ?? key;
  return params ? s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : s;
}

export function formatNumber(locale: Locale, n: number, digits = 0): string {
  // Hermes ships Intl, but keep a deterministic fallback.
  try {
    return n.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-GB', {
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    });
  } catch {
    return n.toFixed(digits);
  }
}

export function formatDate(locale: Locale, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-GB');
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export type { MessageKey };
