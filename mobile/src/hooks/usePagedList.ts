import { useCallback, useEffect, useRef, useState } from 'react';
import { hasMore } from '../api/paging';
import type { Page, PageParams } from '../api/types';

/** First page on mount, `refresh()` for pull-to-refresh, `loadMore()` for the next page. */
export function usePagedList<T>(fetchPage: (p: PageParams) => Promise<Page<T>>, size = 20) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState<Page<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const refresh = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    setError(null);
    try {
      const p = await fetchRef.current({ page: 0, size });
      setPage(p);
      setItems(p.items);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [size]);

  const loadMore = useCallback(async () => {
    if (!page || !hasMore(page) || loadingMore) return;
    setLoadingMore(true);
    try {
      const p = await fetchRef.current({ page: page.page + 1, size });
      setPage(p);
      setItems(prev => [...prev, ...p.items]);
    } catch (e) {
      setError(e);
    } finally {
      setLoadingMore(false);
    }
  }, [page, size, loadingMore]);

  useEffect(() => { void refresh(); }, [refresh]);

  return {
    items, loading, refreshing, loadingMore, error,
    total: page?.totalElements ?? items.length,
    canLoadMore: !!page && hasMore(page),
    refresh, loadMore,
  };
}
