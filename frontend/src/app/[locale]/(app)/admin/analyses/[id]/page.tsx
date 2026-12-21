'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { adminApi } from '@/lib/api';
import type { AnalysisDetail } from '@/lib/types';
import { ZONE_COLORS } from '@/lib/zoneColors';

const ZoneMap = dynamic(() => import('@/components/ZoneMap'), { ssr: false });

const RATING_CLASS: Record<string, string> = {
  LOW: 'app-f', ACCEPTABLE: 'app-p', GOOD: 'app-b',
};

const LABELS: Record<string, Record<string, string>> = {
  fr: {
    LOW: 'Faible', ACCEPTABLE: 'Passable', GOOD: 'Bon',
    RECOMMENDED: 'Recommandée', POSSIBLE_WITH_AMENDMENTS: 'Avec amendements',
    NOT_ADVISED: 'Déconseillée',
    ph: 'pH', carbon: 'Carbone organique', n: 'Azote (N)', p: 'Phosphore (P)',
    k: 'Potassium (K)', salinity: 'Salinité', moisture: 'Humidité',
  },
  en: {
    LOW: 'Low', ACCEPTABLE: 'Acceptable', GOOD: 'Good',
    RECOMMENDED: 'Recommended', POSSIBLE_WITH_AMENDMENTS: 'With amendments',
    NOT_ADVISED: 'Not advised',
    ph: 'pH', carbon: 'Organic carbon', n: 'Nitrogen (N)', p: 'Phosphorus (P)',
    k: 'Potassium (K)', salinity: 'Salinity', moisture: 'Moisture',
  },
};

type Zone = {
  areaHa: number;
  elements: Record<string, { value: number; unit: string; rating: string }>;
};

/** Fixed agronomic order — JSON key order is not meaningful. */
const ELEMENT_ORDER = ['ph', 'carbon', 'n', 'p', 'k', 'salinity', 'moisture'];

export default function AdminAnalysisDetailPage({ params }: { params: { id: string } }) {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const label = (key: string) => LABELS[fr ? 'fr' : 'en'][key] ?? key;

  const [analysis, setAnalysis] = useState<AnalysisDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.analysis(params.id).then(setAnalysis).catch(e => setError(e.message));
  }, [params.id]);

  if (error) {
    return <p className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3">{error}</p>;
  }
  if (!analysis) {
    return <div className="h-8 w-8 animate-spin rounded-full border-2 border-vert border-t-transparent" />;
  }

  const zones: Record<string, Zone> =
    analysis.propertiesJson ? JSON.parse(analysis.propertiesJson) : {};
  const zoneKeys = Object.keys(zones).sort();
  const present = zoneKeys.length ? Object.keys(zones[zoneKeys[0]].elements) : [];
  const elementKeys = [
    ...ELEMENT_ORDER.filter(e => present.includes(e)),
    ...present.filter(e => !ELEMENT_ORDER.includes(e)),
  ];

  return (
    <>
      <p className="mb-2">
        <Link href={`/${locale}/admin`} className="text-vert font-bold hover:underline inline-flex items-center gap-1">
          <ArrowLeft size={16} aria-hidden /> {fr ? 'Retour à la liste' : 'Back to the list'}
        </Link>
      </p>
      <h1 className="text-2xl font-black text-ink mb-1">
        {fr ? "Détail de l'analyse" : 'Analysis detail'}
      </h1>
      <p className="text-muted mb-6">
        {analysis.farmName} — {analysis.areaHa} ha ·{' '}
        {new Date(analysis.requestedAt).toLocaleString(fr ? 'fr-FR' : 'en-GB')}
      </p>

      <div className="grid gap-4 sm:grid-cols-4 mb-8">
        <Stat label={fr ? 'Statut' : 'Status'} value={analysis.status} />
        <Stat label={fr ? 'Paiement' : 'Payment'}
          value={`${analysis.paymentStatus} · ${analysis.amountFcfa.toLocaleString(fr ? 'fr-FR' : 'en-GB')} FCFA`} />
        <Stat label={fr ? 'Réf. Orange' : 'Orange ref.'} value={analysis.orangeTxnRef ?? '—'} />
        <Stat
          label={fr ? 'Fiabilité (R²)' : 'Reliability (R²)'}
          value={analysis.modelR2 != null
            ? String(analysis.modelR2)
            : (fr ? 'non calibrée' : 'uncalibrated')}
        />
      </div>

      {(analysis.farmGeojson || analysis.zonesGeojson) && (
        <section className="mb-8">
          <h2 className="text-lg font-black text-ink mb-3">
            {fr ? 'Carte des zones' : 'Zone map'}
          </h2>
          <div className="card">
            <ZoneMap
              farmGeojson={analysis.farmGeojson}
              zonesGeojson={analysis.zonesGeojson}
              locale={locale}
            />
            {zoneKeys.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-4">
                {zoneKeys.map((key, i) => (
                  <div key={key} className="flex items-center gap-1.5 text-xs">
                    <span className="w-3 h-3 rounded-full"
                      style={{ background: ZONE_COLORS[i % ZONE_COLORS.length] }} />
                    <span className="text-muted">{key} — {zones[key].areaHa.toFixed(1)} ha</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {zoneKeys.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-black text-ink mb-3">
            {fr ? 'Analyse du sol par zone' : 'Per-zone soil analysis'}
          </h2>
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="bg-foret text-white text-left">
                  <th className="px-4 py-3 font-bold">{fr ? 'Élément' : 'Element'}</th>
                  {zoneKeys.map(key => (
                    <th key={key} className="px-4 py-3 font-bold">
                      {key.replace('zone', fr ? 'Zone ' : 'Zone ')}
                      <span className="block font-normal text-green-200 text-xs">
                        {zones[key].areaHa} ha
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {elementKeys.map(element => (
                  <tr key={element} className="border-b border-ligne last:border-0">
                    <td className="px-4 py-3 font-bold text-ink">{label(element)}</td>
                    {zoneKeys.map(key => {
                      const cell = zones[key].elements[element];
                      return (
                        <td key={key} className="px-4 py-3">
                          {cell.value} {cell.unit}
                          <span className={RATING_CLASS[cell.rating] ?? ''}>
                            {label(cell.rating)}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {analysis.recommendations?.length > 0 && (
        <section>
          <h2 className="text-lg font-black text-ink mb-3">
            {fr ? 'Cultures recommandées' : 'Recommended crops'}
          </h2>
          <div className="card p-0 overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="bg-foret text-white text-left">
                  <th className="px-4 py-3 font-bold">#</th>
                  <th className="px-4 py-3 font-bold">{fr ? 'Culture' : 'Crop'}</th>
                  <th className="px-4 py-3 font-bold">{fr ? 'Score' : 'Score'}</th>
                  <th className="px-4 py-3 font-bold">{fr ? 'Verdict' : 'Verdict'}</th>
                  <th className="px-4 py-3 font-bold">{fr ? 'Conseil' : 'Advice'}</th>
                </tr>
              </thead>
              <tbody>
                {analysis.recommendations.map(reco => (
                  <tr key={reco.crop} className="border-b border-ligne last:border-0">
                    <td className="px-4 py-3 text-muted">{reco.rank}</td>
                    <td className="px-4 py-3 font-bold text-ink">
                      {reco.isDesired && <span title={fr ? 'Choisie par le client' : 'Chosen by the customer'}>★ </span>}
                      {reco.crop}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="score-bar w-20">
                          <div className="h-full bg-vert" style={{ width: `${reco.score * 100}%` }} />
                        </div>
                        {Math.round(reco.score * 100)}%
                      </div>
                    </td>
                    <td className="px-4 py-3">{label(reco.verdict)}</td>
                    <td className="px-4 py-3 text-muted">{reco.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="text-xs font-bold text-muted uppercase tracking-wide mb-1">{label}</p>
      <p className="font-black text-ink break-words">{value}</p>
    </div>
  );
}
