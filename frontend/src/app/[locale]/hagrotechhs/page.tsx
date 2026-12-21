'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { pricingApi } from '@/lib/api';

/**
 * HAGROTECHHS product landing — the satellite soil-analysis offer.
 *
 * Public on purpose: this is the page the "Services" menu points at, and a prospect must
 * be able to read it before creating an account. It sits outside the (app) group so no
 * auth guard applies.
 */
export default function HagrotechhsPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';

  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    pricingApi.current().then(p => setPrice(p.amountFcfa)).catch(() => setPrice(null));
  }, []);

  const priceLabel = price === null
    ? (fr ? 'Tarif unique par analyse' : 'One flat fee per analysis')
    : `${price.toLocaleString(fr ? 'fr-FR' : 'en-GB')} FCFA`;

  return (
    <>
      {/* ── Hero ── */}
      <section style={{ background: 'linear-gradient(135deg,#0E3D20 0%,#14532D 55%,#1E7A3C 100%)' }}>
        <div className="wrap grid gap-10 md:grid-cols-2 items-center py-16 md:py-20">
          <div>
            <p className="text-xs font-black tracking-[.18em] uppercase text-soleil mb-4">
              {fr ? 'Burkina Faso — Analyse de sol par satellite'
                  : 'Burkina Faso — Satellite soil analysis'}
            </p>
            <h1 className="text-white font-black text-[2.1rem] md:text-[2.8rem] mb-5">
              {fr ? <>Connaissez votre sol,<br />choisissez la bonne culture&nbsp;!</>
                  : <>Know your soil,<br />choose the right crop!</>}
            </h1>
            <p className="text-green-100 text-[1.02rem] mb-8 max-w-lg">
              {fr
                ? "Sols appauvris ? Rendements en baisse ? Ne plantez jamais à l'aveugle. À partir des limites de votre terrain, nous analysons votre sol par satellite — pH, fertilité, humidité, salinité — et recommandons les cultures les plus rentables pour votre parcelle."
                : 'Depleted soil? Falling yields? Never plant blind. From your field boundary we analyse your soil by satellite — pH, fertility, moisture, salinity — and recommend the most profitable crops for your parcel.'}
            </p>
            <div className="flex gap-3 flex-wrap">
              <Link href={`/${locale}/register`} className="btn btn-om">
                {fr ? 'Analyser mon terrain' : 'Analyse my land'}
              </Link>
              <a href="#comment"
                className="btn border-2 border-white text-white bg-transparent hover:bg-white/10">
                {fr ? 'Voir comment ça marche' : 'See how it works'}
              </a>
            </div>
          </div>

          <SatellitePreview fr={fr} />
        </div>
      </section>

      {/* ── Stats bar ── */}
      <div className="bg-white border-b border-ligne">
        <div className="wrap grid grid-cols-2 md:grid-cols-4 gap-6 py-8 text-center">
          <Stat value="18+" label={fr ? 'Indices sol' : 'Soil indices'} />
          <Stat value="10 m" label={fr ? 'Résolution satellite' : 'Satellite resolution'} />
          <Stat value="20+" label={fr ? 'Cultures analysées' : 'Crops analysed'} />
          <Stat value="Orange Money" label={fr ? 'Paiement mobile' : 'Mobile payment'} />
        </div>
      </div>

      {/* ── Why + how ── */}
      <section id="comment" className="py-14">
        <div className="wrap grid gap-10 md:grid-cols-2 items-start">
          <div>
            <p className="eyebrow mb-2">{fr ? 'Pourquoi HAGROTECHHS ?' : 'Why HAGROTECHHS?'}</p>
            <h2 className="text-[1.6rem] font-black text-ink mb-4">
              {fr ? 'Sécurisez votre investissement agricole'
                  : 'Secure your farming investment'}
            </h2>
            <p className="text-muted mb-5">
              {fr
                ? "Nous croisons les images des satellites européens Sentinel avec des modèles agronomiques pour cartographier votre sol zone par zone :"
                : 'We combine imagery from the European Sentinel satellites with agronomic models to map your soil zone by zone:'}
            </p>
            <ul className="grid gap-3 mb-6">
              {(fr
                ? ['Données satellite mises à jour chaque saison',
                   'pH, carbone, azote, phosphore et potassium estimés par zone',
                   'Humidité du sol et risque de salinité',
                   'Recommandations adaptées aux sols africains',
                   'Rapport PDF téléchargeable, à présenter à votre coopérative ou votre banque',
                   'Paiement simple via Orange Money']
                : ['Satellite data refreshed every season',
                   'pH, carbon, nitrogen, phosphorus and potassium estimated per zone',
                   'Soil moisture and salinity risk',
                   'Recommendations tuned to African soils',
                   'Downloadable PDF report for your cooperative or your bank',
                   'Simple payment through Orange Money']
              ).map(item => (
                <li key={item} className="flex gap-3 text-ink">
                  <span className="text-vert font-black shrink-0">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <blockquote className="border-l-4 border-vert pl-4 text-muted italic mb-6">
              {fr ? '« Vous savez exactement quoi planter, où, et comment corriger votre sol. »'
                  : '"You know exactly what to plant, where, and how to correct your soil."'}
            </blockquote>
            <Link href={`/${locale}/register`} className="btn btn-vert">
              {fr ? 'Faire analyser mon sol' : 'Get my soil analysed'}
            </Link>
          </div>

          <div className="card p-0 overflow-hidden">
            <div className="bg-foret text-white font-black px-6 py-4">
              {fr ? 'Comment ça marche ?' : 'How does it work?'}
            </div>
            <ol className="divide-y divide-ligne">
              <Step n={1}
                title={fr ? 'Tracez votre parcelle' : 'Outline your parcel'}
                desc={fr ? 'sur la carte interactive ou par relevé GPS en marchant sur votre terrain'
                         : 'on the interactive map, or by walking your field with GPS'} />
              <Step n={2}
                title={fr ? 'Sélectionnez vos cultures' : 'Select your crops'}
                desc={fr ? "parmi 20+ espèces adaptées à l'Afrique de l'Ouest"
                         : 'from 20+ species suited to West Africa'} />
              <Step n={3}
                title={fr ? `Payez ${priceLabel}` : `Pay ${priceLabel}`}
                desc={fr ? 'un tarif unique par analyse, réglé depuis votre téléphone via Orange Money'
                         : 'one flat fee per analysis, paid from your phone with Orange Money'} />
              <Step n={4}
                title={fr ? 'Recevez votre rapport' : 'Receive your report'}
                desc={fr ? 'carte des zones de gestion et cultures recommandées, en PDF'
                         : 'management-zone map and recommended crops, as a PDF'} />
            </ol>
          </div>
        </div>
      </section>

      {/* ── Closing CTA ── */}
      <section className="bg-vert-clair py-14">
        <div className="wrap text-center">
          <h2 className="text-[1.7rem] font-black text-ink mb-3">
            {fr ? <>Chaque saison perdue<br />est un manque à gagner</>
                : <>Every wasted season<br />is money left on the table</>}
          </h2>
          <p className="text-muted mb-6 max-w-xl mx-auto">
            {fr ? 'Analysez votre parcelle avant les semis et plantez ce que votre sol peut réellement porter.'
                : 'Analyse your parcel before sowing and plant what your soil can actually carry.'}
          </p>
          <Link href={`/${locale}/register`} className="btn btn-vert">
            {fr ? 'Analyser mon terrain' : 'Analyse my land'}
          </Link>
        </div>
      </section>
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-[1.6rem] font-black text-foret leading-tight">{value}</p>
      <p className="text-[.72rem] font-bold tracking-widest uppercase text-muted mt-1">{label}</p>
    </div>
  );
}

function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <li className="flex gap-4 px-6 py-4">
      <span className="w-7 h-7 shrink-0 rounded-full bg-foret text-white font-black text-sm flex items-center justify-center">
        {n}
      </span>
      <span>
        <b className="text-ink block">{title}</b>
        <span className="text-muted text-sm">{desc}</span>
      </span>
    </li>
  );
}

/** Illustrative NDVI preview — a drawing, not real customer data. */
function SatellitePreview({ fr }: { fr: boolean }) {
  return (
    <div className="rounded-2xl overflow-hidden border border-white/15 shadow-2xl">
      <svg viewBox="0 0 400 300" className="w-full block"
        role="img"
        aria-label={fr ? "Illustration d'une carte satellite de parcelle avec zones colorées"
                       : 'Illustration of a satellite parcel map with coloured zones'}>
        <rect width="400" height="300" fill="#0B2E17" />
        <g opacity=".55">
          <path d="M0 90 Q120 60 220 95 T400 80" stroke="#1E7A3C" strokeWidth="22" fill="none" />
          <path d="M0 190 Q140 160 260 200 T400 185" stroke="#155B2E" strokeWidth="30" fill="none" />
        </g>
        <polygon points="90,70 300,55 330,210 140,245"
          fill="rgba(245,166,35,.15)" stroke="#F5A623" strokeWidth="3" strokeDasharray="8 6" />
        <g>
          <circle cx="150" cy="110" r="8" fill="#C62828" />
          <circle cx="185" cy="120" r="8" fill="#F5A623" />
          <circle cx="220" cy="105" r="8" fill="#FBC02D" />
          <circle cx="250" cy="140" r="8" fill="#F5A623" />
          <circle cx="170" cy="165" r="8" fill="#FBC02D" />
          <circle cx="210" cy="180" r="8" fill="#66BB6A" />
          <circle cx="255" cy="185" r="8" fill="#66BB6A" />
          <circle cx="290" cy="150" r="8" fill="#2E7D32" />
          <circle cx="140" cy="205" r="8" fill="#2E7D32" />
          <circle cx="240" cy="90" r="8" fill="#C62828" />
        </g>
        <text x="24" y="34" fill="#FFE2AE" fontSize="13" fontFamily="sans-serif">
          NDVI — {fr ? 'Parcelle A · zone 3' : 'Parcel A · zone 3'}
        </text>
      </svg>
      <p className="bg-black/30 text-green-100 text-[.7rem] px-4 py-2">
        {fr ? 'Illustration · imagerie Sentinel-2, résolution 10 m'
            : 'Illustration · Sentinel-2 imagery, 10 m resolution'}
      </p>
    </div>
  );
}
