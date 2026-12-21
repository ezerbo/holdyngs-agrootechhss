'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Languages, LogOut, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Account menu on the right of the signed-in header. It opens on hover for mouse users,
 * on click/tap for touch, and on focus or Enter/Space for keyboard users; Escape or a
 * click outside closes it. It holds the user's identity, the FR/EN switch and logout.
 */
export default function UserMenu({ name, email, locale, switchLocale, onLogout }: {
  name: string | null;
  email: string | null;
  locale: string;
  switchLocale: (l: string) => void;
  onLogout: () => void;
}) {
  const t = useTranslations('userMenu');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  const menuId = useId();
  const pointer = useRef<string>('');
  const openedByFocus = useRef(false);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        root.current?.querySelector<HTMLButtonElement>('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // A short delay so moving the pointer from the button to the panel doesn't close it.
  const show = () => { clearTimeout(closeTimer.current); setOpen(true); };
  const hide = () => { clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setOpen(false), 150); };

  return (
    <div ref={root} className="relative"
      onPointerEnter={e => { if (e.pointerType === 'mouse') show(); }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') hide(); }}
      onBlur={e => { if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button type="button"
        onPointerDown={e => { pointer.current = e.pointerType; }}
        // Hover already opened it for a mouse, so a click keeps it open; touch and
        // keyboard (Enter/Space) toggle.
        onClick={() => {
          if (pointer.current === 'mouse') show();
          else if (pointer.current === '' && openedByFocus.current) {
            // Keyboard: focus already opened it, so Enter/Space moves into the menu.
            root.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
          } else setOpen(o => !o);
          pointer.current = '';
          openedByFocus.current = false;
        }}
        onFocus={e => {
          if (e.currentTarget.matches(':focus-visible')) { openedByFocus.current = true; show(); }
        }}
        aria-haspopup="menu" aria-expanded={open} aria-controls={menuId}
        aria-label={t('open')} title={email ?? t('open')}
        className="flex items-center gap-1 rounded-full pl-1 pr-2 py-1 hover:bg-green-800 focus-visible:bg-green-800 transition-colors">
        <span className="w-8 h-8 rounded-full bg-white text-foret flex items-center justify-center">
          <UserRound size={18} aria-hidden />
        </span>
        <ChevronDown size={14} aria-hidden className={`text-green-200 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id={menuId} role="menu"
          className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-ligne bg-white text-ink shadow-xl p-2 z-50">
          <div className="px-3 py-2 border-b border-ligne mb-1">
            <p className="text-[.7rem] uppercase tracking-widest font-bold text-muted">{t('signedInAs')}</p>
            {name && <p className="font-black text-foret truncate">{name}</p>}
            <p className="text-xs text-muted truncate">{email}</p>
          </div>

          <div className="px-3 py-2 flex items-center justify-between gap-2" role="group" aria-label={t('language')}>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Languages size={16} aria-hidden className="text-vert" /> {t('language')}
            </span>
            <div className="flex border border-ligne rounded-full overflow-hidden text-xs font-bold">
              {['fr', 'en'].map(l => (
                <button key={l} type="button" role="menuitemradio" aria-checked={locale === l}
                  onClick={() => { setOpen(false); switchLocale(l); }}
                  className={`px-3 py-1 uppercase transition-colors ${
                    locale === l ? 'bg-foret text-white' : 'text-muted hover:bg-vert-clair'}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>

          <button type="button" role="menuitem"
            onClick={() => { setOpen(false); onLogout(); }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-bold text-[#B3261E] hover:bg-[#FDECEC] transition-colors">
            <LogOut size={16} aria-hidden /> {t('logout')}
          </button>
        </div>
      )}
    </div>
  );
}
