'use client';
import { useEffect, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AlertTriangle, ArrowLeft, CreditCard, Download, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { analysesApi } from '@/lib/api';
import type { AnalysisDetail, RecoView } from '@/lib/types';
import { ZONE_COLORS } from '@/lib/zoneColors';

const ZoneMap = dynamic(() => import('@/components/ZoneMap'), {
  ssr: false,
  loading: () => (
    <div className="h-72 w-full rounded-xl border border-ligne bg-vert-clair flex items-center justify-center text-muted text-sm">
      Chargement de la carte…
    </div>
  ),
});

type SoilElement = { value: number; unit?: string; rating: string };
type ZoneData = { areaHa: number; elements: Record<string, SoilElement> };

const RATING_CHIP: Record<string, string> = {
  GOOD: 'app-b', ACCEPTABLE: 'app-p', LOW: 'app-f',
};
const RATING_FR: Record<string, string> = {
  GOOD: 'Bon', ACCEPTABLE: 'Passable', LOW: 'Faible',
};
const VERDICT_CHIP: Record<string, string> = {
  RECOMMENDED: 'chip-done', POSSIBLE_WITH_AMENDMENTS: 'chip-run', NOT_ADVISED: 'chip-wait',
};
const VERDICT_FR: Record<string, string> = {
  RECOMMENDED: 'Recommandé', POSSIBLE_WITH_AMENDMENTS: 'Amendements', NOT_ADVISED: 'Déconseillé',
};

const STEPS_FR = ['Parcelle', 'Cultures', 'Paiement', 'Résultats'];
const STEPS_EN = ['Field', 'Crops', 'Payment', 'Results'];

export default function AnalysisDetailPage({ params }: { params: { id: string } }) {
  const pathname = usePathname();
  const router = useRouter();
  const locale = pathname.split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const steps = fr ? STEPS_FR : STEPS_EN;

  const [analysis, setAnalysis] = useState<AnalysisDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [mapExpanded, setMapExpanded] = useState(false);
  const tMap = useTranslations('map');
  const tRes = useTranslations('results');

  // Expanded map: Escape collapses it and the page behind doesn't scroll.
  useEffect(() => {
    if (!mapExpanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapExpanded(false); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [mapExpanded]);

  const load = useCallback(() => {
    analysesApi.get(params.id)
      .then(setAnalysis)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!analysis) return;
    if (analysis.status === 'QUEUED' || analysis.status === 'RUNNING') {
      const id = setTimeout(load, 6000);
      return () => clearTimeout(id);
    }
  }, [analysis, load]);

  const handlePay = async () => {
    if (!analysis) return;
    setPaying(true);
    try {
      const res = await analysesApi.pay(analysis.id);
      window.location.href = res.paymentUrl;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Payment failed');
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-foret border-t-transparent" />
      </div>
    );
  }

  if (!analysis) {
    return <div className="wrap py-10 text-[#B3261E]">{error || 'Not found'}</div>;
  }

  const zones = analysis.propertiesJson
    ? (JSON.parse(analysis.propertiesJson) as Record<string, ZoneData>)
    : null;
  const allElements = zones ? Object.keys(Object.values(zones)[0]?.elements ?? {}) : [];
  const zoneKeys = zones ? Object.keys(zones) : [];
  const desired = (analysis.recommendations ?? []).filter((r: RecoView) => r.isDesired);
  const allRecos = [...(analysis.recommendations ?? [])].sort((a: RecoView, b: RecoView) => a.rank - b.rank);

  // Map status to stepper position
  const stepperPos = {
    AWAITING_PAYMENT: 2,
    QUEUED: 3,
    RUNNING: 3,
    DONE: 4,
    FAILED: 3,
  }[analysis.status] ?? 3;

  return (
    <div className="wrap py-10">
      {/* Back */}
      <button onClick={() => router.push(`/${locale}/dashboard`)}
        className="text-sm text-muted hover:text-foret transition-colors mb-6 flex items-center gap-1">
        <ArrowLeft size={16} aria-hidden /> {fr ? 'Tableau de bord' : 'Dashboard'}
      </button>

      {/* 4-step stepper */}
      <Stepper steps={steps} current={stepperPos} />

      {/* Title */}
      <div className="flex items-start justify-between gap-4 flex-wrap mb-8">
        <div>
          <h1 className="text-2xl font-black text-ink">{analysis.farmName}</h1>
          <p className="text-muted text-sm mt-1">
            {analysis.areaHa.toFixed(2)} ha · {new Date(analysis.requestedAt).toLocaleDateString(locale)}
          </p>
        </div>
        {analysis.status === 'AWAITING_PAYMENT' && (
          <button onClick={handlePay} disabled={paying} className="btn btn-om btn-icon disabled:opacity-50">
            <CreditCard size={16} aria-hidden /> {paying ? '…' : (fr ? 'Payer avec Orange Money' : 'Pay with Orange Money')}
          </button>
        )}
      </div>

      {error && (
        <p className="text-[#B3261E] bg-[#FDECEC] px-4 py-3 rounded-xl text-sm mb-6">{error}</p>
      )}

      {/* AWAITING_PAYMENT */}
      {analysis.status === 'AWAITING_PAYMENT' && (
        <div className="max-w-[480px] mx-auto card text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-black text-white mx-auto mb-5"
            style={{ background: '#FF7900' }}>OM</div>
          <h2 className="text-xl font-black mb-6">
            {fr ? 'Finalisez votre paiement' : 'Complete your payment'}
          </h2>
          <p className="text-muted text-sm mb-6">
            {fr
              ? 'Votre analyse est en attente de paiement. Cliquez ci-dessous pour payer via Orange Money.'
              : 'Your analysis is awaiting payment. Click below to pay via Orange Money.'}
          </p>
          <button onClick={handlePay} disabled={paying} className="btn btn-om btn-icon justify-center w-full disabled:opacity-50">
            <CreditCard size={16} aria-hidden /> {paying ? '…' : (fr ? 'Payer avec Orange Money' : 'Pay with Orange Money')}
          </button>
        </div>
      )}

      {/* FAILED */}
      {analysis.status === 'FAILED' && (
        <div role="alert" className="card text-center py-12 max-w-xl mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-[#FDECEC] text-[#B3261E] flex items-center justify-center mx-auto mb-5">
            <AlertTriangle size={28} aria-hidden />
          </div>
          <h2 className="font-black text-ink text-lg mb-2">{tRes('failedTitle')}</h2>
          <p className="text-muted text-sm">{tRes('failedBody')}</p>
          <button onClick={() => router.push(`/${locale}/dashboard`)} className="btn btn-ghost btn-icon mt-6 text-sm py-2">
            <ArrowLeft size={16} aria-hidden /> {fr ? 'Tableau de bord' : 'Dashboard'}
          </button>
        </div>
      )}

      {/* QUEUED / RUNNING */}
      {(analysis.status === 'QUEUED' || analysis.status === 'RUNNING') && (
        <div className="card text-center py-12">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-foret border-t-transparent mx-auto mb-5" />
          <h2 className="font-black text-foret text-lg mb-2">
            {fr ? 'Analyse en cours…' : 'Analysis in progress…'}
          </h2>
          <p className="text-muted text-sm">
            {fr
              ? 'Nos modèles analysent vos données satellite. Résultats dans quelques minutes.'
              : 'Our models are analysing your satellite data. Results in a few minutes.'}
          </p>
          <button onClick={load} className="btn btn-ghost btn-icon mt-6 text-sm py-2">
            <RefreshCw size={16} aria-hidden /> {fr ? 'Rafraîchir' : 'Refresh'}
          </button>
        </div>
      )}

      {/* DONE — full results */}
      {analysis.status === 'DONE' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* LEFT: zone map + R² */}
            <div className="space-y-4">
              {/* Zone map — the real parcel boundary, with each zone's points clipped to it */}
              <div className="card">
                {/* Expanding only restyles this wrapper (fixed overlay); the map is never
                    remounted, and ZoneMap re-measures Leaflet when `expanded` flips. */}
                <div
                  role={mapExpanded ? 'dialog' : undefined}
                  aria-modal={mapExpanded || undefined}
                  aria-label={mapExpanded ? tMap('dialog') : undefined}
                  className={mapExpanded ? 'fixed inset-0 z-[1500] bg-white p-4 sm:p-6 flex flex-col' : ''}>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <p className="eyebrow">{fr ? 'Carte des zones' : 'Zone map'}</p>
                    <button type="button" onClick={() => setMapExpanded(x => !x)}
                      className="btn btn-ghost btn-icon text-xs px-3 py-1.5"
                      aria-pressed={mapExpanded}>
                      {mapExpanded
                        ? <><Minimize2 size={14} aria-hidden /> {tMap('collapse')}</>
                        : <><Maximize2 size={14} aria-hidden /> {tMap('expand')}</>}
                    </button>
                  </div>
                  <ZoneMap
                    farmGeojson={analysis.farmGeojson}
                    zonesGeojson={analysis.zonesGeojson}
                    locale={locale}
                    expanded={mapExpanded}
                    heightClass={mapExpanded ? 'flex-1 min-h-0' : 'h-72'}
                  />
                </div>

                {/* Legend */}
                <div className="flex flex-wrap gap-3 mt-4">
                  {zoneKeys.map((key, i) => (
                    <div key={key} className="flex items-center gap-1.5 text-xs">
                      <span className="w-3 h-3 rounded-full"
                        style={{ background: ZONE_COLORS[i % ZONE_COLORS.length] }} />
                      <span className="text-muted">{key} — {zones![key].areaHa.toFixed(1)} ha</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* R² blockquote */}
              {analysis.modelR2 != null && (
                <blockquote className="border-l-4 border-vert pl-4 italic text-muted text-sm leading-relaxed">
                  {fr
                    ? `Précision du modèle : R² = ${analysis.modelR2.toFixed(3)} · RMSE = ${analysis.modelRmse?.toFixed(3) ?? '—'}`
                    : `Model accuracy: R² = ${analysis.modelR2.toFixed(3)} · RMSE = ${analysis.modelRmse?.toFixed(3) ?? '—'}`}
                </blockquote>
              )}
            </div>

            {/* RIGHT: soil table + desired crops */}
            <div className="space-y-4">
              {/* Soil properties table */}
              {zones && allElements.length > 0 && (
                <div className="card overflow-x-auto">
                  <p className="eyebrow mb-4">{fr ? 'Propriétés du sol' : 'Soil properties'}</p>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-ligne">
                        <th className="text-left pb-2 text-muted font-bold text-xs">
                          {fr ? 'Indice' : 'Index'}
                        </th>
                        {zoneKeys.map(z => (
                          <th key={z} className="text-left pb-2 text-muted font-bold text-xs">{z}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {allElements.map(el => (
                        <tr key={el} className="border-b border-ligne/50">
                          <td className="py-2 font-bold capitalize text-xs">{el}</td>
                          {zoneKeys.map(z => {
                            const e = zones[z]?.elements[el];
                            if (!e) return <td key={z} className="py-2 text-muted text-xs">—</td>;
                            const chipClass = RATING_CHIP[e.rating] ?? 'app-p';
                            const chipLabel = fr ? (RATING_FR[e.rating] ?? e.rating) : e.rating;
                            return (
                              <td key={z} className="py-2 text-xs">
                                {e.value}{e.unit ? ` ${e.unit}` : ''}
                                <span className={chipClass}>{chipLabel}</span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Desired crops card */}
              {desired.length > 0 && (
                <div className="card">
                  <p className="eyebrow mb-4">{fr ? 'Vos cultures choisies' : 'Your chosen crops'}</p>
                  <div className="space-y-3">
                    {desired.map((r: RecoView) => (
                      <div key={r.crop}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-bold text-ink">{r.crop}</span>
                          <span className="font-black text-foret">{(r.score * 100).toFixed(0)}%</span>
                        </div>
                        <div className="score-bar">
                          <div className="h-full rounded-full bg-vert transition-all" style={{ width: `${r.score * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Full recommendations */}
          {allRecos.length > 0 && (
            <div className="card">
              <p className="eyebrow mb-4">{fr ? 'Toutes les recommandations' : 'All recommendations'}</p>
              <div className="space-y-3">
                {allRecos.map((r: RecoView) => (
                  <div key={r.rank} className="flex items-center gap-4">
                    <span className="w-6 text-xs text-muted text-right shrink-0">{r.rank}</span>
                    <span className="font-bold text-sm text-ink w-32 shrink-0">{r.crop}</span>
                    <div className="flex-1 score-bar">
                      <div className="h-full rounded-full bg-vert" style={{ width: `${r.score * 100}%` }} />
                    </div>
                    <span className="text-xs font-bold text-foret w-10 text-right shrink-0">
                      {(r.score * 100).toFixed(0)}%
                    </span>
                    <span className={`chip ${VERDICT_CHIP[r.verdict] ?? 'chip-run'} text-xs shrink-0`}>
                      {fr ? (VERDICT_FR[r.verdict] ?? r.verdict) : r.verdict}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PDF report — the API redirects to a short-lived signed URL for the object */}
          {analysis.reportUrl && (
            <a href={analysesApi.reportHref(analysis.id, locale)}
              className="btn btn-vert btn-icon">
              <Download size={16} aria-hidden /> {tRes('download')}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="flex items-center mb-10">
      {steps.map((label, i) => (
        <div key={i} className={`flex items-center ${i < steps.length - 1 ? 'flex-1' : ''}`}>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black border-2 ${
              i < current
                ? 'bg-vert border-vert text-white'
                : i === current
                ? 'bg-foret border-foret text-white'
                : 'bg-white border-ligne text-muted'
            }`}>
              {i < current ? '✓' : i + 1}
            </div>
            <span className={`text-xs font-bold whitespace-nowrap hidden sm:block ${
              i < current ? 'text-vert' : i === current ? 'text-foret' : 'text-muted'
            }`}>
              {label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className={`flex-1 h-0.5 mx-2 ${i < current ? 'bg-vert' : 'bg-ligne'}`} />
          )}
        </div>
      ))}
    </div>
  );
}
