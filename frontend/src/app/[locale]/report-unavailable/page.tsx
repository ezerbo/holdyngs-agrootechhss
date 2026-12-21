import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, FileX2, LayoutDashboard } from 'lucide-react';

/** Must match ReportUnavailableException.Reason slugs on the API. */
const REASONS = ['not-found', 'not-ready', 'no-report', 'missing'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where the API sends the browser when a PDF report can't be served
 * (GET /api/analyses/{id}/report → 302 here with ?analysisId=&reason=).
 */
export default async function ReportUnavailablePage({ params: { locale }, searchParams }: {
  params: { locale: string };
  searchParams: { analysisId?: string; reason?: string };
}) {
  const t = await getTranslations({ locale, namespace: 'reportError' });
  const reason = REASONS.find(r => r === searchParams.reason);
  // Only ever link to a well-formed id: this page is reachable with any query string.
  const analysisId = searchParams.analysisId && UUID.test(searchParams.analysisId)
    ? searchParams.analysisId : null;

  return (
    <div className="wrap py-16 max-w-lg">
      <div className="card text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#FDECEC] text-[#B3261E] flex items-center justify-center mx-auto mb-5">
          <FileX2 size={28} aria-hidden />
        </div>
        <p className="eyebrow mb-2">{t('eyebrow')}</p>
        <h1 className="text-2xl font-black text-ink mb-3">{t('title')}</h1>
        <p className="text-muted mb-8">{t(reason ?? 'generic')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {analysisId && reason !== 'not-found' && (
            <Link href={`/${locale}/analyses/${analysisId}`} className="btn btn-vert btn-icon">
              <ArrowLeft size={16} aria-hidden /> {t('back')}
            </Link>
          )}
          <Link href={`/${locale}/dashboard`} className="btn btn-ghost btn-icon">
            <LayoutDashboard size={16} aria-hidden /> {t('dashboard')}
          </Link>
        </div>
      </div>
    </div>
  );
}
