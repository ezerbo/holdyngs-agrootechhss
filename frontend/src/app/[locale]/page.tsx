'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const SERVICES = [
  { icon: '🛰️', title: 'HAGROTECHHS', badge: 'Nouveau', desc: "Analyse de sol par satellite : pH, NPK, salinité et recommandations de cultures, avec rapport téléchargeable.", href: true },
  { icon: '🧪', title: 'Analyse des Sols', desc: "Connaissez votre sol avant d'investir ! Ph, NPK, salinité — avec un plan de fertilité et un calendrier de fertilisation." },
  { icon: '🌿', title: 'Engrais Organiques', desc: "Biochar, Bokashi, Super Magro Liquide — restaurez la fertilité de vos sols et multipliez vos rendements durablement." },
  { icon: '🍊', title: 'Agrumes Hautement Rentables', desc: "Jusqu'à 600 kg/pied/an ! Orangers, tangelos, clémentiniers greffés + formation et fiche technique offertes." },
  { icon: '📡', title: 'Recherche Géo-satellitaire', desc: "Trouvez l'eau sur votre terrain grâce au satellite. Forages à haut débit : plus de 10 m³/heure garantis." },
  { icon: '💧', title: 'Bassins Piscicoles & Stockage', desc: "Bassins en feuilles galvanisées, garantie 3 ans. Pisciculture et irrigation assurées toute l'année." },
  { icon: '🌳', title: 'Pépinières Forestières', desc: "Moringa, baobab, acacia, flamboyant — espèces ligneuses, fertilitaires et ornementales pour vos reboisements." },
  { icon: '🚜', title: 'Équipements & Matériels', desc: "Fourniture de matériels agricoles modernes pour mécaniser et optimiser vos exploitations." },
  { icon: '🛠️', title: 'Aménagements Hydroagricoles', desc: "Conception et installation de systèmes d'irrigation adaptés pour maximiser la productivité de vos parcelles." },
];

export default function HomePage() {
  const locale = usePathname().split('/')[1] || 'fr';

  return (
    <div>
      {/* ── Ce que nous offrons ── */}
      <section className="py-12 md:py-16">
        <div className="wrap">
          <p className="eyebrow mb-1">Ce que nous offrons</p>
          <h2 className="text-[1.9rem] font-black text-ink mb-1">Nos Produits &amp; Services</h2>
          <p className="text-muted max-w-[44rem] mb-7 text-sm">
            Des solutions agricoles complètes, de l&apos;analyse du sol à la récolte, pour une agriculture durable et rentable.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SERVICES.map(s => (
              s.href ? (
                <Link
                  key={s.title}
                  href={`/${locale}/register`}
                  className="block bg-white border border-ligne rounded-[14px] p-5 hover:-translate-y-0.5 hover:shadow-lg transition-all no-underline text-ink"
                >
                  <OfferCard s={s} />
                </Link>
              ) : (
                <div key={s.title} className="bg-white border border-ligne rounded-[14px] p-5 cursor-default">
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
              Échantillon de sol analysé en laboratoire
            </div>
            <div>
              <p className="eyebrow mb-1">Analyse des Sols</p>
              <h2 className="text-[1.6rem] font-black mb-3">Sécurisez votre investissement agricole</h2>
              <p className="text-muted mb-3 text-sm leading-relaxed">
                Ne plantez jamais à l&apos;aveugle ! Nous analysons les paramètres clés de votre sol : Ph, taux de NPK disponible,
                salinité, conductibilité électrique — et identifions les cultures les plus favorables.
              </p>
              <p className="text-muted mb-4 text-sm leading-relaxed">
                Au-delà de l&apos;analyse, vous recevez un plan de gestion de fertilité complet et un calendrier de fertilisation organique personnalisé.
              </p>
              <blockquote
                className="border-l-4 border-vert bg-vert-clair pl-4 pr-3 py-3 rounded-r-xl italic text-foret font-semibold text-sm mb-5"
              >
                « En 14 mois, le Ph de notre sol est passé de 5,93 à 7,2 ! »
              </blockquote>
              <Link href={`/${locale}/register`} className="btn btn-vert">
                Faire analyser mon sol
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
              <p className="eyebrow mb-1">Recherche Géo-satellitaire</p>
              <h2 className="text-[1.6rem] font-black mb-3">Trouvez l&apos;eau cachée sous votre terrain</h2>
              <p className="text-muted mb-3 text-sm leading-relaxed">
                Sans eau, pas de production rentable. À partir des coordonnées GPS de votre terrain, nous localisons les meilleures nappes souterraines.
              </p>
              <p className="text-muted mb-5 text-sm leading-relaxed">
                Résultat : des forages à haut débit capables de fournir plus de 10 m³ d&apos;eau par heure — de quoi irriguer vos parcelles toute l&apos;année.
              </p>
              <button className="btn btn-ghost">Lancer une recherche d&apos;eau</button>
            </div>
            <div
              className="order-1 md:order-2 rounded-2xl min-h-[220px] flex items-center justify-center text-white font-bold text-center p-4 text-base"
              style={{ background: 'linear-gradient(150deg,#2B3A67,#14532D)' }}
            >
              Carte satellite de recherche d&apos;eau souterraine
            </div>
          </div>
        </div>
      </section>

      {/* ── Passez à l'action + Coordonnées ── */}
      <section id="contact" className="py-12 bg-white">
        <div className="wrap">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-start">
            <div>
              <span className="chip chip-done text-[.78rem] mb-3 inline-block">Passez à l&apos;action</span>
              <h2 className="text-[2rem] font-black mb-3 text-ink">Chaque saison perdue<br />est un manque à gagner</h2>
              <p className="text-muted text-sm leading-relaxed mb-2">
                Analyse de sol, engrais organiques, forages, bassins, agrumes greffés — <strong className="text-ink">tout commence par un simple message</strong>.
              </p>
              <p className="text-muted text-sm leading-relaxed mb-6">
                Notre équipe vous répond rapidement pour un devis gratuit et des conseils personnalisés adaptés à votre terrain et vos objectifs.
              </p>
              <a
                href="https://wa.me/22670083155"
                target="_blank" rel="noopener noreferrer"
                className="btn text-white text-base"
                style={{ background: '#25D366', padding: '.95rem 1.8rem' }}
              >
                💬 Discuter sur WhatsApp
              </a>
            </div>

            {/* Nos Coordonnées */}
            <div className="bg-white border border-ligne rounded-[18px] px-7 py-6">
              <h3 className="text-[1.2rem] font-black mb-4">Nos Coordonnées</h3>
              {[
                {
                  icon: '📍',
                  label: 'Adresse',
                  lines: ['Commune rurale de Bama, village de Sangoulema', '06 BP 6017 Bobo-Dioulasso, Burkina Faso'],
                },
                {
                  icon: '📞',
                  label: 'Téléphone',
                  lines: ['+226 76 79 91 05', 'WhatsApp : +226 70 08 31 55'],
                },
                {
                  icon: '🌐',
                  label: 'Web',
                  lines: ['holdyngsagrootechhss.com', 'facebook.com/agroinnovationser'],
                },
                {
                  icon: '📄',
                  label: 'Légal',
                  lines: ['RCCM : BF ADRI2019A094', 'N° IFU : 00125747P'],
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

function OfferCard({ s }: { s: typeof SERVICES[number] }) {
  return (
    <>
      <div className="w-[42px] h-[42px] rounded-[11px] bg-vert-clair flex items-center justify-center text-2xl mb-3">
        {s.icon}
      </div>
      <h3 className="text-[1.02rem] font-bold text-foret mb-1">
        {s.title}
        {s.badge && (
          <span className="inline-block text-[.66rem] font-black ml-2 align-middle px-1.5 py-px rounded-full" style={{ background: '#F5A623', color: '#3a2a00' }}>
            {s.badge}
          </span>
        )}
      </h3>
      <p className="text-[.86rem] text-muted m-0">{s.desc}</p>
    </>
  );
}
