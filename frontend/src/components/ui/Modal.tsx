'use client';
import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Dialog built on the native <dialog> element and showModal(): the browser supplies the
 * top layer (above the navbar and Leaflet), focus trapping, inert background and Escape.
 * A click on the backdrop closes it, focus returns to the opener, the page doesn't scroll.
 */
export default function Modal({ open, title, onClose, children, footer, wide }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const t = useTranslations('common');
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    // Start on the first field rather than the close button.
    dialog.querySelector<HTMLElement>('input, select, textarea')?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog ref={ref} aria-labelledby={titleId}
      // Escape: let React state drive closing instead of the browser closing it behind our back.
      onCancel={e => { e.preventDefault(); onClose(); }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
      className={`modal p-0 rounded-2xl border border-ligne bg-white w-[calc(100%-2rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'} shadow-2xl`}>
      <div className="p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <h2 id={titleId} className="text-lg font-black text-ink">{title}</h2>
          <button type="button" onClick={onClose} className="icon-btn -mt-1 -mr-2" aria-label={t('close')} title={t('close')}>
            <X size={18} aria-hidden />
          </button>
        </div>
        {children}
        {footer && <div className="flex justify-end gap-2 mt-6 flex-wrap">{footer}</div>}
      </div>
    </dialog>
  );
}
