'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { getEmail, isAuthed } from '@/lib/auth';
import { authApi } from '@/lib/api';

function Leaf({ inverted, company }: { inverted?: boolean; company?: boolean }) {
  return (
    <span
      className="w-7 h-7 rounded-full flex items-center justify-center text-base shrink-0 font-bold"
      style={{
        background: inverted ? '#fff' : '#14532D',
        color: inverted ? '#14532D' : '#fff',
      }}
    >
      {company ? '🌱' : '🌿'}
    </span>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const locale = pathname.split('/')[1] || 'fr';
  const [authed, setAuthed] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const e = getEmail();
    const signedIn = isAuthed();
    setAuthed(signedIn);
    setEmail(e);
    if (!signedIn) { setIsAdmin(false); return; }
    // The cookie only carries the address; the role has to come from the API.
    authApi.me().then(me => setIsAdmin(me.role === 'ADMIN')).catch(() => setIsAdmin(false));
  }, [pathname]);

  const switchLocale = (l: string) => {
    const parts = pathname.split('/');
    parts[1] = l;
    router.push(parts.join('/') || '/');
  };

  const logout = async () => {
    try { await authApi.logout(); } catch { /* ignore */ }
    setAuthed(false);
    setEmail(null);
    router.push(`/${locale}/login`);
  };

  if (authed) {
    return (
      <header style={{ background: '#14532D' }} className="text-white sticky top-0 z-50">
        <div className="wrap flex items-center justify-between py-3">
          <Link href={`/${locale}/${isAdmin ? 'admin' : 'dashboard'}`}
            className="flex items-center gap-2 font-bold text-base no-underline text-white">
            <Leaf inverted />
            HAGROTECHHS
          </Link>
          <div className="flex items-center gap-4 text-sm">
            {isAdmin && (
              <Link href={`/${locale}/admin`} className="text-green-200 hover:text-white transition-colors font-semibold">
                {locale === 'fr' ? 'Administration' : 'Admin'}
              </Link>
            )}
            <span className="text-green-200 hidden sm:block text-xs truncate max-w-[180px]">{email}</span>
            <button onClick={logout} className="text-green-300 hover:text-white transition-colors text-sm">
              {locale === 'fr' ? 'Déconnexion' : 'Logout'}
            </button>
            <LocaleSwitcher locale={locale} switchLocale={switchLocale} dark />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="bg-white border-b border-ligne sticky top-0 z-50" style={{ boxShadow: '0 1px 0 #E1E8E1' }}>
      <div className="wrap flex items-center py-4 gap-6">
        <Link href={`/${locale}`} className="flex items-center gap-2 font-black text-[1.02rem] text-foret no-underline shrink-0 tracking-wide">
          <Leaf company />
          HOLDYNGS AGROOTECHHSS
        </Link>

        <nav className="hidden md:flex items-center gap-5 text-[.92rem] font-semibold text-ink flex-1">
          <Link href={`/${locale}`} className="hover:text-foret transition-colors">
            {locale === 'fr' ? 'Accueil' : 'Home'}
          </Link>
          <ServicesMenu locale={locale} />
          <Link href={`/${locale}#contact`} className="hover:text-foret transition-colors">
            {locale === 'fr' ? 'Contact' : 'Contact'}
          </Link>
          <a
            href="https://wa.me/22670083155"
            target="_blank" rel="noopener noreferrer"
            className="btn text-white text-xs px-3 py-1.5"
            style={{ background: '#25D366' }}
          >
            WhatsApp
          </a>
        </nav>

        <div className="flex items-center gap-3 text-sm ml-auto">
          <Link href={`/${locale}/login`} className="text-ink hover:text-foret transition-colors hidden sm:block font-semibold">
            {locale === 'fr' ? 'Connexion' : 'Login'}
          </Link>
          <Link href={`/${locale}/register`} className="btn btn-vert">
            {locale === 'fr' ? 'Commencer' : 'Get started'}
          </Link>
          <LocaleSwitcher locale={locale} switchLocale={switchLocale} />
        </div>
      </div>
    </header>
  );
}

/**
 * "Services" menu. One entry for now — HAGROTECHHS — but the parent brand sells several
 * lines, so this is a menu rather than a link from the start.
 */
function ServicesMenu({ locale }: { locale: string }) {
  const fr = locale === 'fr';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className="flex items-center gap-1 font-semibold text-ink hover:text-foret transition-colors"
      >
        Services
        <span aria-hidden className={`text-[.65rem] transition-transform ${open ? 'rotate-180' : ''}`}>▼</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full mt-2 w-72 rounded-2xl border border-ligne bg-white shadow-xl p-2 z-50"
        >
          <Link
            role="menuitem"
            href={`/${locale}/hagrotechhs`}
            onClick={() => setOpen(false)}
            className="flex gap-3 rounded-xl px-3 py-3 hover:bg-vert-clair transition-colors no-underline"
          >
            <span aria-hidden className="text-xl leading-none">🛰️</span>
            <span>
              <span className="block font-black text-foret">HAGROTECHHS</span>
              <span className="block text-xs text-muted">
                {fr ? 'Analyse de sol par satellite' : 'Satellite soil analysis'}
              </span>
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}

function LocaleSwitcher({ locale, switchLocale, dark }: { locale: string; switchLocale: (l: string) => void; dark?: boolean }) {
  return (
    <div className={`flex border rounded overflow-hidden text-xs font-bold ${dark ? 'border-green-600' : 'border-ligne'}`}>
      {['fr', 'en'].map(l => (
        <button
          key={l}
          onClick={() => switchLocale(l)}
          className={`px-2 py-1 uppercase transition-colors ${
            locale === l
              ? dark ? 'bg-white text-foret' : 'bg-foret text-white'
              : dark ? 'text-green-300 hover:bg-green-800' : 'text-muted hover:bg-vert-clair'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
