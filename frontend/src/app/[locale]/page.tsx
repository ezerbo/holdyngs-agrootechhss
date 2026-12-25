'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const SERVICES = [
  { key: 'hagrotechhs', icon: '🛰️', isNew: true, href: true },
  { key: 'soil', icon: '🧪' },
  { key: 'fertilizer', icon: '🌿' },
  { key: 'citrus', icon: '🍊' },
  { key: 'water', icon: '📡' },
  { key: 'ponds', icon: '💧' },
  { key: 'nursery', icon: '🌳' },
  { key: 'equipment', icon: '🚜' },
  { key: 'irrigation', icon: '🛠️' },
] as const;

type Service = { key: string; icon: string; isNew?: boolean; href?: boolean };

export default function HomePage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const t = useTranslations('home');

  return (
    <div>
      {/* ── Ce que nous offrons ── */}
      <section className="py-12 md:py-16">
        <div className="wrap">
          <p className="eyebrow mb-1">{t('offerEyebrow')}</p>
          <h2 className="text-[1.9rem] font-black text-ink mb-1">{t('offerTitle')}</h2>
          <p className="text-muted max-w-[44rem] mb-7 text-sm">
            {t('offerIntro')}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SERVICES.map((s: Service) => (
              s.href ? (
                <Link
                  key={s.key}
                  href={`/${locale}/register`}
                  className="block bg-white border border-ligne rounded-[14px] p-5 hover:-translate-y-0.5 hover:shadow-lg transition-all no-underline text-ink"
                >
                  <OfferCard s={s} />
                </Link>
              ) : (
                <div key={s.key} className="bg-white border border-ligne rounded-[14px] p-5 cursor-default">
                  <OfferCard s={s} />
                </div>
              )
            ))}
          </div>
        </div>
      </section>

      {/* ── Feature: Analyse des Sols ── */}
      <section className="py-12 bg-white">
        <div className="wrap">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
            {/* Image placeholder */}
            <div
              className="rounded-2xl min-h-[220px] flex items-center justify-center text-white font-bold text-center p-4 text-base"
              style={{ background: 'linear-gradient(150deg,#1E7A3C,#14532D)' }}
            >
              {t('soilImage')}
            </div>
            <div>
              <p className="eyebrow mb-1">{t('soilEyebrow')}</p>
              <h2 className="text-[1.6rem] font-black mb-3">{t('soilTitle')}</h2>
              <p className="text-muted mb-3 text-sm leading-relaxed">
                {t('soilP1')}
              </p>
              <p className="text-muted mb-4 text-sm leading-relaxed">
                {t('soilP2')}
              </p>
              <blockquote
                className="border-l-4 border-vert bg-vert-clair pl-4 pr-3 py-3 rounded-r-xl italic text-foret font-semibold text-sm mb-5"
              >
                {t('soilQuote')}
              </blockquote>
              <Link href={`/${locale}/register`} className="btn btn-vert">
                {t('soilCta')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feature: Géo-satellitaire (flip) ── */}
      <section className="py-12">
        <div className="wrap">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
            <div className="order-2 md:order-1">
              <p className="eyebrow mb-1">{t('waterEyebrow')}</p>
              <h2 className="text-[1.6rem] font-black mb-3">{t('waterTitle')}</h2>
              <p className="text-muted mb-3 text-sm leading-relaxed">
                {t('waterP1')}
              </p>
              <p className="text-muted mb-5 text-sm leading-relaxed">
                {t('waterP2')}
              </p>
              <button className="btn btn-ghost">{t('waterCta')}</button>
            </div>
            <div
              className="order-1 md:order-2 rounded-2xl min-h-[220px] flex items-center justify-center text-white font-bold text-center p-4 text-base"
              style={{ background: 'linear-gradient(150deg,#2B3A67,#14532D)' }}
            >
              {t('waterImage')}
            </div>
          </div>
        </div>
      </section>

      {/* ── Passez à l'action + Coordonnées ── */}
      <section id="contact" className="py-12 bg-white">
        <div className="wrap">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-start">
            <div>
              <span className="chip chip-done text-[.78rem] mb-3 inline-block">{t('actionChip')}</span>
              <h2 className="text-[2rem] font-black mb-3 text-ink">{t('actionTitle1')}<br />{t('actionTitle2')}</h2>
              <p className="text-muted text-sm leading-relaxed mb-2">
                {t('actionP1Start')}<strong className="text-ink">{t('actionP1Strong')}</strong>.
              </p>
              <p className="text-muted text-sm leading-relaxed mb-6">
                {t('actionP2')}
              </p>
              <a
                href="https://wa.me/22670083155"
                target="_blank" rel="noopener noreferrer"
                className="btn text-white text-base"
                style={{ background: '#25D366', padding: '.95rem 1.8rem' }}
              >
                💬 {t('whatsappCta')}
              </a>
            </div>

            {/* Nos Coordonnées */}
            <div className="bg-white border border-ligne rounded-[18px] px-7 py-6">
              <h3 className="text-[1.2rem] font-black mb-4">{t('contactTitle')}</h3>
              {[
                {
                  icon: '📍',
                  label: t('address'),
                  lines: [t('addressLine1'), '06 BP 6017 Bobo-Dioulasso, Burkina Faso'],
                },
                {
                  icon: '📞',
                  label: t('phone'),
                  lines: ['+226 76 79 91 05', 'WhatsApp : +226 70 08 31 55'],
                },
                {
                  icon: '🌐',
                  label: t('web'),
                  lines: ['holdyngsagrootechhss.com', 'facebook.com/agroinnovationser'],
                },
                {
                  icon: '📄',
                  label: t('legal'),
                  lines: ['RCCM : BF ADRI2019A094', `${t('ifu')} : 00125747P`],
                },
              ].map(row => (
                <div key={row.label} className="flex gap-3 py-3 border-b border-ligne last:border-0">
                  <div className="w-9 h-9 rounded-[10px] bg-vert-clair flex items-center justify-center text-lg shrink-0 text-foret">
                    {row.icon}
                  </div>
                  <div>
                    <strong className="block text-sm text-ink">{row.label}</strong>
                    {row.lines.map(l => (
                      <span key={l} className="block text-xs text-muted">{l}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function OfferCard({ s }: { s: Service }) {
  const t = useTranslations('home');
  return (
    <>
      <div className="w-[42px] h-[42px] rounded-[11px] bg-vert-clair flex items-center justify-center text-2xl mb-3">
        {s.icon}
      </div>
      <h3 className="text-[1.02rem] font-bold text-foret mb-1">
        {t(`services.${s.key}.title`)}
        {s.isNew && (
          <span className="inline-block text-[.66rem] font-black ml-2 align-middle px-1.5 py-px rounded-full" style={{ background: '#F5A623', color: '#3a2a00' }}>
            {t('new')}
          </span>
        )}
      </h3>
      <p className="text-[.86rem] text-muted m-0">{t(`services.${s.key}.desc`)}</p>
    </>
  );
}
