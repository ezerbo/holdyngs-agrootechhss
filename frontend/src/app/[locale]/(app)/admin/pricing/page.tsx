'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Save } from 'lucide-react';
import { adminApi, pricingApi } from '@/lib/api';
import type { Page, PriceView } from '@/lib/types';
import Pagination from '@/components/ui/Pagination';
import { usePageParam } from '@/lib/usePageParam';

const PAGE_SIZE = 10;

export default function AdminPricingPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';

  const [current, setCurrent] = useState<PriceView | null>(null);
  const [history, setHistory] = useState<Page<PriceView> | null>(null);
  const [page, setPage] = usePageParam();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadHistory = useCallback(() => {
    adminApi.pricingHistory({ page, size: PAGE_SIZE }).then(setHistory).catch(e => setError(e.message));
  }, [page]);

  const load = () => {
    pricingApi.current().then(setCurrent).catch(e => setError(e.message));
    if (page === 0) loadHistory(); else setPage(0);   // the new price lands on page 1
  };

  useEffect(() => { pricingApi.current().then(setCurrent).catch(e => setError(e.message)); }, []);
  useEffect(loadHistory, [loadHistory]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError(fr ? 'Saisissez un montant supérieur à zéro.' : 'Enter an amount greater than zero.');
      return;
    }
    setSaving(true);
    try {
      await adminApi.setPrice(Math.round(value), note);
      setAmount('');
      setNote('');
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const money = (n: number) => `${n.toLocaleString(fr ? 'fr-FR' : 'en-GB')} FCFA`;

  return (
    <>
      <h1 className="text-2xl font-black text-ink mb-1">
        {fr ? 'Prix par analyse' : 'Price per analysis'}
      </h1>
      <p className="text-muted mb-6">
        {fr
          ? "Chaque changement crée une nouvelle ligne : l'historique n'est jamais modifié, et une analyse déjà payée conserve le montant facturé."
          : 'Every change appends a new row: history is never rewritten, and an analysis already paid keeps the amount it was charged.'}
      </p>

      {error && (
        <p className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3 mb-4">{error}</p>
      )}

      <div className="grid gap-6 md:grid-cols-3 mb-8">
        <div className="card md:col-span-1">
          <p className="eyebrow mb-2">{fr ? 'Prix actuel' : 'Current price'}</p>
          <p className="text-3xl font-black text-foret">
            {current ? money(current.amountFcfa) : '—'}
          </p>
          {current?.effectiveFrom && (
            <p className="text-xs text-muted mt-2">
              {fr ? 'Depuis le ' : 'Since '}
              {new Date(current.effectiveFrom).toLocaleDateString(fr ? 'fr-FR' : 'en-GB')}
              {current.setBy ? ` · ${current.setBy}` : ''}
            </p>
          )}
        </div>

        <form onSubmit={submit} className="card md:col-span-2 grid gap-4 sm:grid-cols-2 items-end">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">
              {fr ? 'Nouveau prix (FCFA)' : 'New price (FCFA)'}
            </span>
            <input
              type="number" min={1} required value={amount}
              onChange={e => setAmount(e.target.value)}
              className="border border-ligne rounded-xl px-3 py-2 text-sm" placeholder="15000" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-ink">
              {fr ? 'Motif (facultatif)' : 'Note (optional)'}
            </span>
            <input
              value={note} onChange={e => setNote(e.target.value)} maxLength={200}
              className="border border-ligne rounded-xl px-3 py-2 text-sm"
              placeholder={fr ? 'Ex : ajustement saison 2026' : 'e.g. 2026 season adjustment'} />
          </label>
          <button className="btn btn-vert btn-icon self-start sm:col-span-2" disabled={saving}>
            <Save size={16} aria-hidden />
            {saving ? (fr ? 'Enregistrement…' : 'Saving…') : (fr ? 'Appliquer le prix' : 'Apply price')}
          </button>
        </form>
      </div>

      <h2 className="text-lg font-black text-ink mb-3">
        {fr ? 'Historique des prix' : 'Price history'}
      </h2>
      <div className="card p-0 overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="bg-foret text-white text-left">
              <th className="px-4 py-3 font-bold">{fr ? 'Montant' : 'Amount'}</th>
              <th className="px-4 py-3 font-bold">{fr ? 'En vigueur le' : 'Effective from'}</th>
              <th className="px-4 py-3 font-bold">{fr ? 'Défini par' : 'Set by'}</th>
              <th className="px-4 py-3 font-bold">{fr ? 'Motif' : 'Note'}</th>
            </tr>
          </thead>
          <tbody>
            {history?.items.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-muted">—</td></tr>
            )}
            {history?.items.map((price, index) => (
              <tr key={`${price.effectiveFrom}-${index}`} className="border-b border-ligne last:border-0">
                <td className="px-4 py-3 font-bold text-ink">
                  {money(price.amountFcfa)}
                  {index === 0 && history!.page === 0 && (
                    <span className="chip chip-done ml-2">{fr ? 'actuel' : 'current'}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-muted">
                  {new Date(price.effectiveFrom).toLocaleString(fr ? 'fr-FR' : 'en-GB')}
                </td>
                <td className="px-4 py-3">{price.setBy ?? '—'}</td>
                <td className="px-4 py-3 text-muted">{price.note || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination data={history} onChange={setPage} className="mt-3" />
    </>
  );
}
