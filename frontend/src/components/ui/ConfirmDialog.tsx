'use client';
import { Trash2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Modal from './Modal';

/** Yes/no confirmation for destructive actions, in place of window.confirm(). */
export default function ConfirmDialog({ open, title, message, confirmLabel, busy, onConfirm, onCancel }: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('common');
  return (
    <Modal open={open} title={title} onClose={onCancel}
      footer={<>
        <button type="button" className="btn btn-ghost btn-icon" onClick={onCancel} autoFocus>
          <X size={16} aria-hidden /> {t('cancel')}
        </button>
        <button type="button" className="btn btn-danger btn-icon" onClick={onConfirm} disabled={busy}>
          <Trash2 size={16} aria-hidden /> {confirmLabel ?? t('delete')}
        </button>
      </>}>
      <p className="text-muted">{message}</p>
    </Modal>
  );
}
