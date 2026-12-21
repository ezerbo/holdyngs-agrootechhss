'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, CreditCard, ArrowLeft, ArrowRight, MapPinned, Smartphone } from 'lucide-react';
import { farmsApi, analysesApi, pricingApi, cropsApi } from '@/lib/api';
import type { CropView } from '@/lib/types';
import type { FarmMapResult } from '@/components/FarmMap';

const FarmMap = dynamic(() => import('@/components/FarmMap'), {
  ssr: false,
  loading: () => (
    <div className="h-80 w-full rounded-2xl border border-ligne bg-vert-clair flex items-center justify-center text-muted text-sm">
      Chargement de la carte…
    </div>
  ),
});

/** French names for the seeded catalogue; crops an admin adds later show their own name. */
const CROP_FR: Record<string, string> = {
  Maize: 'Maïs', Sorghum: 'Sorgho', Millet: 'Mil', Rice: 'Riz',
  Cowpea: 'Niébé', Groundnut: 'Arachide', Soybean: 'Soja', 'Common Bean': 'Haricot',
  Tomato: 'Tomate', Onion: 'Oignon', Cabbage: 'Chou', Lettuce: 'Laitue',
  Mango: 'Manguier', Cashew: 'Anacardier', Citrus: 'Agrumes', Papaya: 'Papayer',
};

const CATEGORIES = ['CEREAL', 'LEGUME', 'MARKET_GARDEN', 'FRUIT'];
const CAT_LABEL: Record<string, { fr: string; en: string }> = {
  CEREAL: { fr: 'Céréales', en: 'Cereals' },
  LEGUME: { fr: 'Légumineuses', en: 'Legumes' },
  MARKET_GARDEN: { fr: 'Maraîcher', en: 'Market Garden' },
  FRUIT: { fr: 'Fruitier', en: 'Fruits' },
};

const STEPS_FR = ['Parcelle', 'Cultures', 'Paiement', 'Résultats'];
const STEPS_EN = ['Field', 'Crops', 'Payment', 'Results'];

export default function NewAnalysisPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const router = useRouter();

  const steps = fr ? STEPS_FR : STEPS_EN;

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

  // The catalogue comes from the API so crops an admin adds show up here (and on mobile).
  const [catalogue, setCatalogue] = useState<CropView[]>([]);

  useEffect(() => {
    pricingApi.current().then(p => setPrice(p.amountFcfa)).catch(() => setPrice(null));
    cropsApi.list().then(setCatalogue).catch(e => setError(e.message));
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
                <MapPinned size={14} aria-hidden className="inline -mt-0.5" /> {fr ? 'Dessiner sur la carte' : 'Draw on map'}
              </TabBtn>
              <TabBtn active={mapTab === 'gps'} onClick={() => setMapTab('gps')}>
                <Smartphone size={14} aria-hidden className="inline -mt-0.5" /> {fr ? 'Relevé GPS' : 'GPS walk'}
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

            {CATEGORIES.map(cat => {
              const cropsByCat = catalogue.filter(c => c.category === cat);
              if (cropsByCat.length === 0) return null;
              return (
                <div key={cat}>
                  <p className="cat">{fr ? CAT_LABEL[cat].fr : CAT_LABEL[cat].en}</p>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {cropsByCat.map(c => (
                      // The API matches desired crops by their catalogue name.
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={selected.has(c.name)}
                        onClick={() => toggle(c.name)}
                        className={`pick inline-flex items-center gap-1${selected.has(c.name) ? ' on' : ''}`}
                      >
                        {selected.has(c.name) && <Check size={14} aria-hidden />}
                        {fr ? (CROP_FR[c.name] ?? c.name) : c.name}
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
              className="btn btn-vert btn-icon disabled:opacity-40"
            >
              {fr ? 'Continuer vers le paiement' : 'Continue to payment'} <ArrowRight size={16} aria-hidden />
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

            <button onClick={handlePay} disabled={loading} className="btn btn-om btn-icon justify-center w-full disabled:opacity-50">
              <CreditCard size={16} aria-hidden /> {loading ? '…' : (fr ? 'Payer avec Orange Money' : 'Pay with Orange Money')}
            </button>
          </div>

          <button onClick={() => setUiStep(0)}
            className="mt-4 text-sm text-muted hover:text-foret transition-colors flex items-center gap-1 mx-auto">
            <ArrowLeft size={16} aria-hidden /> {fr ? 'Modifier la parcelle' : 'Edit field'}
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
