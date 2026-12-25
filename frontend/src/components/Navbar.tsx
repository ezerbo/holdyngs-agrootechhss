'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogIn, Menu, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { authApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import UserMenu from './UserMenu';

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
  const { status, me, clear, update } = useSession();
  const authed = status === 'authenticated';
  const isAdmin = me?.role === 'ADMIN';
  const t = useTranslations('nav');
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the phone menu whenever the route changes (a link in it was followed).
  useEffect(() => { setMenuOpen(false); }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const switchLocale = (l: string) => {
    // Signed in: remember it on the account too, so emails and the PDF follow.
    if (authed && me?.preferredLocale !== l) {
      authApi.updateMe({ preferredLocale: l }).then(update).catch(() => { /* still switch the UI */ });
    }
    const parts = pathname.split('/');
    parts[1] = l;
    router.push((parts.join('/') || '/') + window.location.search);
  };

  const logout = async () => {
    try { await authApi.logout(); } catch { /* ignore */ }
    clear();
    router.push(`/${locale}/login`);
    router.refresh();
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
            <UserMenu name={me?.name ?? null} email={me?.email ?? null} locale={locale}
              switchLocale={switchLocale} onLogout={logout} />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="bg-white border-b border-ligne sticky top-0 z-50" style={{ boxShadow: '0 1px 0 #E1E8E1' }}>
      <div className="wrap flex items-center py-3 lg:py-4 gap-3 lg:gap-6">
        {/* On phones the name goes on two lines so the header fits a 320px screen. The full
            link row needs ~1000px (French), so below lg the links live in the ☰ menu. */}
        <Link href={`/${locale}`} className="flex items-center gap-2 font-black text-[.8rem] sm:text-[1.02rem] leading-tight text-foret no-underline shrink-0 tracking-wide">
          <Leaf company />
          <span className="flex flex-col sm:flex-row sm:gap-[.3em]">
            <span>HOLDYNGS</span><span>AGROOTECHHSS</span>
          </span>
        </Link>

        <nav className="hidden lg:flex items-center gap-5 text-[.92rem] font-semibold text-ink flex-1">
          <Link href={`/${locale}`} className="hover:text-foret transition-colors">
            {t('home')}
          </Link>
          <ServicesMenu locale={locale} />
          <Link href={`/${locale}#contact`} className="hover:text-foret transition-colors">
            {t('contact')}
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

        <div className="flex items-center gap-2 sm:gap-3 text-sm ml-auto">
          <Link href={`/${locale}/login`} className="text-ink hover:text-foret transition-colors hidden lg:flex items-center gap-1.5 font-semibold whitespace-nowrap">
            <LogIn size={16} aria-hidden /> {t('login')}
          </Link>
          <Link href={`/${locale}/register`} className="btn btn-vert hidden min-[400px]:inline-block px-4 py-2 text-xs sm:px-6 sm:py-3 sm:text-sm whitespace-nowrap">
            {t('register')}
          </Link>
          <LocaleSwitcher locale={locale} switchLocale={switchLocale} />
          <button
            type="button"
            onClick={() => setMenuOpen(o => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? t('closeMenu') : t('openMenu')}
            className="lg:hidden w-9 h-9 flex items-center justify-center rounded-full text-foret hover:bg-vert-clair transition-colors"
          >
            {menuOpen ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav" className="lg:hidden border-t border-ligne bg-white">
          <div className="wrap py-2 flex flex-col text-[.95rem] font-semibold text-ink">
            <Link href={`/${locale}`} onClick={() => setMenuOpen(false)} className="py-3 border-b border-ligne">
              {t('home')}
            </Link>
            <Link href={`/${locale}/hagrotechhs`} onClick={() => setMenuOpen(false)} className="py-3 border-b border-ligne">
              <span className="block"><span aria-hidden className="mr-2">🛰️</span>HAGROTECHHS</span>
              <span className="block text-xs text-muted font-normal">{t('servicesSoil')}</span>
            </Link>
            <Link href={`/${locale}#contact`} onClick={() => setMenuOpen(false)} className="py-3 border-b border-ligne">
              {t('contact')}
            </Link>
            <a href="https://wa.me/22670083155" target="_blank" rel="noopener noreferrer" className="py-3 border-b border-ligne">
              <span aria-hidden className="mr-2">💬</span>WhatsApp
            </a>
            <div className="flex gap-3 py-4">
              <Link href={`/${locale}/login`} onClick={() => setMenuOpen(false)} className="btn btn-ghost flex-1 text-center">
                {t('login')}
              </Link>
              <Link href={`/${locale}/register`} onClick={() => setMenuOpen(false)} className="btn btn-vert flex-1 text-center">
                {t('register')}
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}

/**
 * "Services" menu. One entry for now — HAGROTECHHS — but the parent brand sells several
 * lines, so this is a menu rather than a link from the start.
 */
function ServicesMenu({ locale }: { locale: string }) {
  const t = useTranslations('nav');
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
        {t('services')}
        <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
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
                {t('servicesSoil')}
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
