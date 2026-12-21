'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowRight, CreditCard, Eye, Plus, Sprout } from 'lucide-react';
import { analysesApi } from '@/lib/api';
import type { AnalysisSummary, Page } from '@/lib/types';
import Pagination from '@/components/ui/Pagination';
import { usePageParam } from '@/lib/usePageParam';

const PAGE_SIZE = 9;   // a 3 x 3 grid

const GRADIENT = 'linear-gradient(120deg,#1E7A3C 0 30%,#66BB6A 30% 55%,#F5A623 55% 70%,#FBC02D 70% 85%,#2E7D32 85%)';

const CHIP: Record<string, string> = {
  DONE: 'chip chip-done',
  RUNNING: 'chip chip-run',
  QUEUED: 'chip chip-run',
  AWAITING_PAYMENT: 'chip chip-wait',
  FAILED: 'chip chip-wait',
};

export default function DashboardPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const router = useRouter();
  const t = useTranslations('dashboardCount');
  const [page, setPage] = usePageParam();
  const [data, setData] = useState<Page<AnalysisSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    analysesApi.list({ page, size: PAGE_SIZE })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [page]);

  const analyses = data?.items ?? [];
  // The count is every analysis the customer has, not just this page.
  const count = String(data?.totalElements ?? 0).padStart(2, '0');

  const statusLabel = (s: string) => {
    if (fr) {
      const m: Record<string, string> = {
        DONE: 'Terminé', RUNNING: 'En cours', QUEUED: 'En attente',
        AWAITING_PAYMENT: 'À payer', FAILED: 'Échoué',
      };
      return m[s] ?? s;
    }
    const m: Record<string, string> = {
      DONE: 'Done', RUNNING: 'Running', QUEUED: 'Queued',
      AWAITING_PAYMENT: 'Awaiting payment', FAILED: 'Failed',
    };
    return m[s] ?? s;
  };

  return (
    <div className="wrap py-10">
      <div className="flex items-center justify-between mb-8 gap-4 flex-wrap">
        <div>
          <p className="eyebrow mb-1">{fr ? 'Tableau de bord' : 'Dashboard'}</p>
          <h1 className="text-2xl font-black text-ink">
            {data ? t('title', { count }) : (fr ? 'Mes analyses' : 'My analyses')}
          </h1>
        </div>
        <Link href={`/${locale}/analyses/new`} className="btn btn-vert btn-icon">
          <Plus size={16} aria-hidden /> {fr ? 'Nouvelle analyse' : 'New analysis'}
        </Link>
      </div>

      {loading && (
        <div className="flex justify-center py-24">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-foret border-t-transparent" />
        </div>
      )}

      {error && (
        <p className="text-[#B3261E] bg-[#FDECEC] border border-[#f5c6c4] px-4 py-3 rounded-xl text-sm">{error}</p>
      )}

      {!loading && !error && analyses.length === 0 && (
        <div className="text-center py-24">
          <Sprout size={40} aria-hidden className="mx-auto mb-4 text-vert" />
          <p className="text-muted text-lg mb-6">
            {fr ? 'Aucune analyse pour l\'instant.' : 'No analyses yet.'}
          </p>
          <Link href={`/${locale}/analyses/new`} className="btn btn-vert btn-icon">
            <Plus size={16} aria-hidden /> {fr ? 'Analyser mon premier terrain' : 'Analyse my first field'}
          </Link>
        </div>
      )}

      {!loading && analyses.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {analyses.map(a => (
            <div key={a.id} className="card flex flex-col gap-4">
              {/* Mini satellite preview */}
              <div className="h-28 rounded-xl" style={{ background: GRADIENT }} />

              <div className="flex-1">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="font-bold text-ink text-base leading-tight">{a.farmName}</h3>
                  <span className={CHIP[a.status] ?? 'chip chip-run'}>
                    {statusLabel(a.status)}
                  </span>
                </div>
                <p className="text-muted text-xs">
                  {a.areaHa.toFixed(2)} ha · {new Date(a.requestedAt).toLocaleDateString(locale)}
                </p>
              </div>

              <button
                onClick={() => router.push(`/${locale}/analyses/${a.id}`)}
                className="btn btn-ghost btn-icon justify-center text-sm py-2"
              >
                {a.status === 'DONE'
                  ? <><ArrowRight size={16} aria-hidden /> {fr ? 'Voir les résultats' : 'View results'}</>
                  : a.status === 'AWAITING_PAYMENT'
                  ? <><CreditCard size={16} aria-hidden /> {fr ? 'Finaliser le paiement' : 'Complete payment'}</>
                  : <><Eye size={16} aria-hidden /> {fr ? 'Suivre l\'analyse' : 'Track analysis'}</>}
              </button>
            </div>
          ))}
        </div>
      )}

      {!loading && <Pagination data={data} onChange={setPage} className="mt-8" />}
    </div>
  );
}
