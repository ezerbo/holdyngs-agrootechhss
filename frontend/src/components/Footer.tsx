'use client';
export default function Footer() {
  return (
    <footer style={{ background: '#0E2A18' }} className="text-green-300 pt-12 pb-8 mt-auto">
      <div className="wrap grid grid-cols-1 md:grid-cols-3 gap-10 mb-10">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-sm shrink-0">🌿</span>
            <span className="font-bold text-white text-base">HAGROTECHHS</span>
          </div>
          <p className="text-sm leading-relaxed text-green-400">
            Des données satellite au service de l&apos;agriculture africaine.
          </p>
        </div>

        <div>
          <p className="text-xs font-bold tracking-widest uppercase text-green-500 mb-4">Navigation</p>
          <ul className="space-y-2 text-sm">
            {[
              ['#how', 'Fonctionnement'],
              ['#price', 'Tarifs'],
              ['#contact', 'Contact'],
            ].map(([href, label]) => (
              <li key={href}>
                <a href={href} className="hover:text-white transition-colors">{label}</a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold tracking-widest uppercase text-green-500 mb-4">Contact</p>
          <ul className="space-y-2 text-sm">
            <li>📧 contact@hagrotechhs.com</li>
            <li>📞 +226 00 00 00 00</li>
            <li>
              <a href="https://wa.me/22600000000" target="_blank" rel="noopener noreferrer"
                className="hover:text-white transition-colors">
                💬 WhatsApp
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="wrap border-t border-green-900 pt-6 text-xs text-green-600 text-center">
        © 2025 HOLDYNGS AgrootechHSS · Tous droits réservés
      </div>
    </footer>
  );
}
