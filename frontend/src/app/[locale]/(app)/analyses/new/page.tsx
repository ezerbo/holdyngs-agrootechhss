'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { farmsApi, analysesApi, pricingApi } from '@/lib/api';
import type { FarmMapResult } from '@/components/FarmMap';

const FarmMap = dynamic(() => import('@/components/FarmMap'), {
  ssr: false,
  loading: () => (
    <div className="h-80 w-full rounded-2xl border border-ligne bg-vert-clair flex items-center justify-center text-muted text-sm">
      Chargement de la carte…
    </div>
  ),
});

type Crop = { id: string; fr: string; en: string; cat: string };

const CROPS: Crop[] = [
  { id: 'Maize',       fr: 'Maïs',       en: 'Maize',        cat: 'Céréales' },
  { id: 'Sorghum',     fr: 'Sorgho',     en: 'Sorghum',      cat: 'Céréales' },
  { id: 'Millet',      fr: 'Mil',        en: 'Millet',       cat: 'Céréales' },
  { id: 'Rice',        fr: 'Riz',        en: 'Rice',         cat: 'Céréales' },
  { id: 'Cowpea',      fr: 'Niébé',      en: 'Cowpea',       cat: 'Légumineuses' },
  { id: 'Groundnut',   fr: 'Arachide',   en: 'Groundnut',    cat: 'Légumineuses' },
  { id: 'Soybean',     fr: 'Soja',       en: 'Soybean',      cat: 'Légumineuses' },
  { id: 'Common Bean', fr: 'Haricot',    en: 'Common Bean',  cat: 'Légumineuses' },
  { id: 'Tomato',      fr: 'Tomate',     en: 'Tomato',       cat: 'Maraîcher' },
  { id: 'Onion',       fr: 'Oignon',     en: 'Onion',        cat: 'Maraîcher' },
  { id: 'Cabbage',     fr: 'Chou',       en: 'Cabbage',      cat: 'Maraîcher' },
  { id: 'Lettuce',     fr: 'Laitue',     en: 'Lettuce',      cat: 'Maraîcher' },
  { id: 'Mango',       fr: 'Manguier',   en: 'Mango',        cat: 'Fruitier' },
  { id: 'Cashew',      fr: 'Anacardier', en: 'Cashew',       cat: 'Fruitier' },
  { id: 'Citrus',      fr: 'Agrumes',    en: 'Citrus',       cat: 'Fruitier' },
  { id: 'Papaya',      fr: 'Papayer',    en: 'Papaya',       cat: 'Fruitier' },
];

const CATS_FR = ['Céréales', 'Légumineuses', 'Maraîcher', 'Fruitier'];
const CATS_EN = ['Cereals', 'Legumes', 'Market Garden', 'Fruits'];
const CAT_MAP: Record<string, string> = {
  Céréales: 'Cereals', Légumineuses: 'Legumes', Maraîcher: 'Market Garden', Fruitier: 'Fruits',
};

const STEPS_FR = ['Parcelle', 'Cultures', 'Paiement', 'Résultats'];
const STEPS_EN = ['Field', 'Crops', 'Payment', 'Results'];

export default function NewAnalysisPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const router = useRouter();

  const steps = fr ? STEPS_FR : STEPS_EN;
  const cats = fr ? CATS_FR : CATS_EN;

  // 0 = field+crops form, 1 = payment card
  const [uiStep, setUiStep] = useState(0);
  const [mapTab, setMapTab] = useState<'map' | 'gps'>('map');
  const [farmName, setFarmName] = useState('');
  const [mapResult, setMapResult] = useState<FarmMapResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // The flat fee is set by an admin and is what the API will actually charge —
  // never derive it from the area here, or the quote won't match the invoice.
  const [price, setPrice] = useState<number | null>(null);

  useEffect(() => {
    pricingApi.current().then(p => setPrice(p.amountFcfa)).catch(() => setPrice(null));
  }, []);

  const toggle = (id: string) =>
    setSelected(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });

  const canContinue = farmName.trim() && mapResult;

  const handlePay = async () => {
    if (!mapResult) return;
    setError('');
    setLoading(true);
    try {
      const farm = await farmsApi.create({
        name: farmName, source: 'MAP',
        ring: mapResult.ring, areaHa: mapResult.areaHa,
      });
      const analysis = await analysesApi.create(farm.id, Array.from(selected));
      const session = await analysesApi.pay(analysis.id);
      window.location.href = session.paymentUrl;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (fr ? 'Paiement échoué' : 'Payment failed'));
      setLoading(false);
    }
  };

  // Stepper index: uiStep 0 → active step index 0; uiStep 1 → active step index 2
  const stepperCurrent = uiStep === 0 ? 0 : 2;

  return (
    <div className="wrap py-10 max-w-2xl">
      {/* 4-step stepper */}
      <Stepper steps={steps} current={stepperCurrent} />

      {/* ── Step 0: Field + Crops ── */}
      {uiStep === 0 && (
        <div className="space-y-8">
          {/* Field section */}
          <section>
            <p className="eyebrow mb-2">{fr ? 'Étape 1' : 'Step 1'}</p>
            <h2 className="text-xl font-black mb-4">{fr ? 'Votre parcelle' : 'Your field'}</h2>

            <div className="mb-4">
              <label className="block text-sm font-bold text-ink mb-1">
                {fr ? 'Nom de la parcelle' : 'Field name'}
              </label>
              <input
                value={farmName}
                onChange={e => setFarmName(e.target.value)}
                placeholder={fr ? 'Ex : Parcelle nord-est' : 'E.g. Northeast field'}
                className="w-full border border-ligne rounded-xl px-3 py-2.5 text-sm focus:border-vert"
              />
            </div>

            {/* Map/GPS tabs */}
            <div className="flex gap-0 mb-4 rounded-xl border border-ligne overflow-hidden w-fit">
              <TabBtn active={mapTab === 'map'} onClick={() => setMapTab('map')}>
                🗺 {fr ? 'Dessiner sur la carte' : 'Draw on map'}
              </TabBtn>
              <TabBtn active={mapTab === 'gps'} onClick={() => setMapTab('gps')}>
                📍 {fr ? 'Relevé GPS' : 'GPS walk'}
              </TabBtn>
            </div>

            {mapTab === 'map' ? (
              <>
                <p className="text-sm text-muted mb-3">
                  {fr
                    ? 'Cliquez sur la carte pour délimiter votre parcelle. Minimum 3 points.'
                    : 'Click the map to outline your field. Minimum 3 points.'}
                </p>
                <FarmMap onResult={r => setMapResult(r)} locale={locale} />
                {mapResult && (
                  <p className="text-sm text-vert font-bold mt-2">
                    ✓ {mapResult.areaHa.toFixed(2)} ha {fr ? 'tracés' : 'drawn'}
                  </p>
                )}
              </>
            ) : (
              <div className="bg-vert-clair rounded-2xl p-6 text-center">
                <p className="text-3xl mb-3">📱</p>
                <p className="font-bold text-foret mb-2">
                  {fr ? 'Relevé GPS sur le terrain' : 'GPS field walk'}
                </p>
                <p className="text-sm text-muted">
                  {fr
                    ? 'Marchez le long des bords de votre parcelle avec votre téléphone. Fonctionnalité disponible dans l\'application mobile.'
                    : 'Walk the boundary of your field with your phone. Available in the mobile app.'}
                </p>
              </div>
            )}
          </section>

          {/* Crops section */}
          <section>
            <p className="eyebrow mb-2">{fr ? 'Étape 2' : 'Step 2'}</p>
            <h2 className="text-xl font-black mb-4">
              {fr ? 'Sélectionnez vos cultures' : 'Select your crops'}
            </h2>

            {cats.map((cat, ci) => {
              const catKey = fr ? cat : (Object.entries(CAT_MAP).find(([, v]) => v === cat)?.[0] ?? cat);
              const cropsByCat = CROPS.filter(c => c.cat === catKey);
              return (
                <div key={cat}>
                  <p className="cat">{cat}</p>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {cropsByCat.map(c => (
                      <button
                        key={c.id}
                        onClick={() => toggle(c.id)}
                        className={`pick${selected.has(c.id) ? ' on' : ''}`}
                      >
                        {selected.has(c.id) ? '✔ ' : ''}{fr ? c.fr : c.en}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {selected.size > 0 && (
              <p className="text-sm text-vert font-bold mt-2">
                {selected.size} {fr ? 'culture(s) sélectionnée(s)' : 'crop(s) selected'}
              </p>
            )}
          </section>

          <div className="flex justify-end">
            <button
              onClick={() => setUiStep(1)}
              disabled={!canContinue}
              className="btn btn-vert disabled:opacity-40"
            >
              {fr ? 'Continuer vers le paiement →' : 'Continue to payment →'}
            </button>
          </div>
        </div>
      )}

      {/* ── Step 1: Payment OM card ── */}
      {uiStep === 1 && (
        <div className="max-w-[480px] mx-auto">
          {/* OM card */}
          <div className="card text-center">
            {/* OM logo */}
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-black text-white mx-auto mb-5"
              style={{ background: '#FF7900' }}>
              OM
            </div>
            <h2 className="text-xl font-black mb-1">{fr ? 'Orange Money' : 'Orange Money'}</h2>
            <p className="text-muted text-sm mb-6">
              {fr ? 'Paiement sécurisé · Reçu par SMS' : 'Secure payment · SMS receipt'}
            </p>

            <table className="w-full text-sm mb-6">
              <tbody>
                <SummaryRow label={fr ? 'Parcelle' : 'Field'} value={farmName} />
                <SummaryRow label={fr ? 'Superficie' : 'Area'} value={`${mapResult?.areaHa.toFixed(2)} ha`} />
                <SummaryRow
                  label={fr ? 'Cultures' : 'Crops'}
                  value={`${selected.size} ${fr ? 'culture(s)' : 'crop(s)'}`}
                />
                <SummaryRow
                  label={fr ? 'Prix' : 'Price'}
                  value={price === null
                    ? '…'
                    : `${price.toLocaleString(fr ? 'fr-FR' : 'en-GB')} FCFA`}
                  bold
                />
              </tbody>
            </table>

            {error && (
              <p className="text-[#B3261E] text-sm bg-[#FDECEC] px-4 py-3 rounded-xl mb-4">{error}</p>
            )}

            <button onClick={handlePay} disabled={loading} className="btn btn-om w-full disabled:opacity-50">
              {loading ? '…' : (fr ? 'Payer avec Orange Money' : 'Pay with Orange Money')}
            </button>
          </div>

          <button onClick={() => setUiStep(0)}
            className="mt-4 text-sm text-muted hover:text-foret transition-colors block mx-auto">
            ← {fr ? 'Modifier la parcelle' : 'Edit field'}
          </button>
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
              i <= current ? 'text-foret' : 'text-muted'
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

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-xs font-bold transition-colors ${
        active ? 'bg-foret text-white' : 'bg-white text-muted hover:bg-vert-clair'
      }`}
    >
      {children}
    </button>
  );
}

function SummaryRow({ label, value, bold }: { label: string; value?: string; bold?: boolean }) {
  return (
    <tr className="border-b border-ligne">
      <td className="text-left py-2.5 text-muted">{label}</td>
      <td className={`text-right py-2.5 ${bold ? 'font-black text-foret text-base' : 'font-bold text-ink'}`}>
        {value ?? '—'}
      </td>
    </tr>
  );
}
