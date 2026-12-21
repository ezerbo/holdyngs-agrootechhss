'use client';
import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * The current list page, kept in the URL (?page=2, 1-based for people) so reloads, the
 * back button and shared links land on the same page. Returns the zero-based index the
 * API expects. Pages using this must sit under a <Suspense> boundary ((app)/layout has one).
 */
export function usePageParam(key = 'page'): [number, (page: number) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = Number(params.get(key));
  const page = Number.isInteger(raw) && raw > 1 ? raw - 1 : 0;

  const setPage = useCallback((next: number) => {
    const q = new URLSearchParams(params.toString());
    if (next <= 0) q.delete(key); else q.set(key, String(next + 1));
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [params, router, pathname, key]);

  return [page, setPage];
}
