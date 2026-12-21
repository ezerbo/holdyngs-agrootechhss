'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Page } from '@/lib/types';

/**
 * Shared pager for every list view. Pages are zero-based, as the API returns them.
 * Renders nothing when the list is empty; the arrows only appear past one page.
 */
export default function Pagination<T>({ data, onChange, className = '' }: {
  data: Page<T> | null;
  onChange: (page: number) => void;
  className?: string;
}) {
  const t = useTranslations('pagination');
  if (!data || data.totalElements === 0) return null;

  const from = data.page * data.size + 1;
  const to = Math.min(from + data.items.length - 1, data.totalElements);
  const last = Math.max(data.totalPages - 1, 0);

  return (
    <nav aria-label={t('label')}
      className={`flex items-center justify-between gap-4 flex-wrap text-sm text-muted ${className}`}>
      <span>{t('range', { from, to, total: data.totalElements })}</span>
      {data.totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button type="button" className="pager-btn" onClick={() => onChange(data.page - 1)}
            disabled={data.page <= 0} aria-label={t('previous')} title={t('previous')}>
            <ChevronLeft size={16} aria-hidden />
          </button>
          <span className="font-bold text-ink" aria-live="polite">
            {t('page', { page: data.page + 1, pages: data.totalPages })}
          </span>
          <button type="button" className="pager-btn" onClick={() => onChange(data.page + 1)}
            disabled={data.page >= last} aria-label={t('next')} title={t('next')}>
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
      )}
    </nav>
  );
}
