import type { Page, PageParams } from './types';

/**
 * Accepts every list shape the backend has served or may serve and returns one `Page<T>`:
 * - a bare array (the original list endpoints),
 * - the backend's `PageResponse` record: `{ items, page, size, totalElements, totalPages }`,
 * - a raw Spring Data `Page`: `{ content, number, size, totalElements, totalPages }`.
 * Screens only ever see `Page<T>`, so a server-side switch to pagination needs no UI change.
 */
export function normalizePage<T>(raw: unknown): Page<T> {
  if (Array.isArray(raw)) {
    return { items: raw as T[], page: 0, size: raw.length, totalElements: raw.length, totalPages: 1 };
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const items = (Array.isArray(o.items) ? o.items : Array.isArray(o.content) ? o.content : null) as T[] | null;
    if (items) {
      const page = num(o.page ?? o.number, 0);
      const size = num(o.size, items.length);
      const totalElements = num(o.totalElements, items.length);
      const totalPages = num(o.totalPages, size > 0 ? Math.ceil(totalElements / size) : 1);
      return { items, page, size, totalElements, totalPages };
    }
  }
  throw new Error('Unexpected list response shape');
}

export const hasMore = (p: Page<unknown>): boolean => p.page + 1 < p.totalPages;

export function pageQuery(params?: PageParams): string {
  if (!params) return '';
  const q: string[] = [];
  if (params.page != null) q.push(`page=${params.page}`);
  if (params.size != null) q.push(`size=${params.size}`);
  return q.length ? `?${q.join('&')}` : '';
}

/** Walks every page (bounded) — for small lists such as "pick one of my farms". */
export async function fetchAll<T>(
  fetchPage: (p: PageParams) => Promise<Page<T>>,
  size = 50,
  maxPages = 20,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const p = await fetchPage({ page, size });
    out.push(...p.items);
    if (!hasMore(p)) break;
  }
  return out;
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
