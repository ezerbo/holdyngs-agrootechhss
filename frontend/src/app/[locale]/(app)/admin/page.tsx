'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { adminApi } from '@/lib/api';
import type { AnalysisSummary } from '@/lib/types';

const STATUSES = ['AWAITING_PAYMENT', 'QUEUED', 'RUNNING', 'DONE', 'FAILED'];

const CHIP: Record<string, string> = {
  DONE: 'chip chip-done', RUNNING: 'chip chip-run', QUEUED: 'chip chip-run',
  AWAITING_PAYMENT: 'chip chip-wait', FAILED: 'chip chip-wait',
};

const LABELS: Record<string, Record<string, string>> = {
  fr: {
    DONE: 'Terminée', RUNNING: 'En cours', QUEUED: 'En file',
    AWAITING_PAYMENT: 'À payer', FAILED: 'Échouée',
    PENDING: 'En attente', PAID: 'Payé', REFUNDED: 'Remboursé',
  },
  en: {
    DONE: 'Done', RUNNING: 'Running', QUEUED: 'Queued',
    AWAITING_PAYMENT: 'Awaiting payment', FAILED: 'Failed',
    PENDING: 'Pending', PAID: 'Paid', REFUNDED: 'Refunded',
  },
};

export default function AdminAnalysesPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const label = (key: string) => LABELS[fr ? 'fr' : 'en'][key] ?? key;

  const [filters, setFilters] = useState({ from: '', to: '', email: '', status: '' });
  const [rows, setRows] = useState<AnalysisSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await adminApi.analyses({
        // The API expects ISO instants; a date input gives a plain day.
        from: filters.from ? `${filters.from}T00:00:00Z` : undefined,
        to: filters.to ? `${filters.to}T23:59:59Z` : undefined,
        email: filters.email || undefined,
        status: filters.status || undefined,
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <h1 className="text-2xl font-black text-ink mb-6">
        {fr ? 'Toutes les analyses' : 'All analyses'}
      </h1>

      <form
        className="card mb-6 grid gap-4 md:grid-cols-5 items-end"
        onSubmit={e => { e.preventDefault(); load(); }}
      >
        <Field label={fr ? 'Du' : 'From'} type="date" value={filters.from}
          onChange={v => setFilters(f => ({ ...f, from: v }))} />
        <Field label={fr ? 'Au' : 'To'} type="date" value={filters.to}
          onChange={v => setFilters(f => ({ ...f, to: v }))} />
        <Field label={fr ? 'Client (e-mail)' : 'Customer (email)'} type="email" value={filters.email}
          onChange={v => setFilters(f => ({ ...f, email: v }))} placeholder="awa@exemple.bf" />
        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-ink">{fr ? 'Statut' : 'Status'}</span>
          <select
            className="border border-ligne rounded-xl px-3 py-2 text-sm"
            value={filters.status}
            onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}
          >
            <option value="">{fr ? 'Tous' : 'All'}</option>
            {STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </label>
        <button className="btn btn-vert">{fr ? 'Filtrer' : 'Filter'}</button>
      </form>

      {error && (
        <p className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3 mb-4">{error}</p>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="bg-foret text-white text-left">
              <Th>{fr ? 'Parcelle' : 'Farm'}</Th>
              <Th>{fr ? 'Superficie' : 'Area'}</Th>
              <Th>{fr ? 'Demandée le' : 'Requested'}</Th>
              <Th>{fr ? 'Statut' : 'Status'}</Th>
              <Th>{fr ? 'Paiement' : 'Payment'}</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">…</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">
                {fr ? 'Aucune analyse ne correspond à ces filtres.'
                    : 'No analysis matches these filters.'}
              </td></tr>
            )}
            {!loading && rows.map(row => (
              <tr key={row.id} className="border-b border-ligne last:border-0">
                <td className="px-4 py-3 font-bold text-ink">{row.farmName}</td>
                <td className="px-4 py-3">{row.areaHa} ha</td>
                <td className="px-4 py-3 text-muted">
                  {new Date(row.requestedAt).toLocaleDateString(fr ? 'fr-FR' : 'en-GB')}
                </td>
                <td className="px-4 py-3">
                  <span className={CHIP[row.status] ?? 'chip'}>{label(row.status)}</span>
                </td>
                <td className="px-4 py-3">{label(row.paymentStatus)}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/${locale}/admin/analyses/${row.id}`}
                    className="text-vert font-bold hover:underline">
                    {fr ? 'Détail →' : 'Detail →'}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return <th className="px-4 py-3 font-bold">{children}</th>;
}

function Field({ label, value, onChange, type = 'text', placeholder }: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-bold text-ink">{label}</span>
      <input
        type={type} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className="border border-ligne rounded-xl px-3 py-2 text-sm"
      />
    </label>
  );
}
