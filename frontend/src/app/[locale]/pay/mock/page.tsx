'use client';
import { Suspense, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

const BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:8080';

/**
 * Local stand-in for the Orange Money checkout page.
 *
 * `PaymentService` returns this URL while the aggregator integration is pending, so a
 * developer can complete the loop by firing the same webhook the aggregator would send.
 * It only works against a backend with no webhook secret configured (local dev).
 */
function MockCheckout() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const params = useSearchParams();
  const ref = params.get('ref') ?? '';
  const analysisId = params.get('analysis');
  const amount = params.get('amount');

  const [state, setState] = useState<'idle' | 'sending' | 'paid' | 'error'>('idle');
  const backTo = analysisId ? `/${locale}/analyses/${analysisId}` : `/${locale}/dashboard`;

  const send = async (status: 'PAID' | 'FAILED') => {
    setState('sending');
    try {
      const res = await fetch(`${BASE}/api/webhooks/orange-money`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orangeTxnRef: ref, status })
      });
      setState(res.ok ? 'paid' : 'error');
    } catch {
      setState('error');
    }
  };

  return (
    <div className="wrap py-16 max-w-lg">
      <div className="card">
        <p className="eyebrow mb-2">{fr ? 'Simulation' : 'Sandbox'}</p>
        <h1 className="text-2xl font-black text-ink mb-1">
          {fr ? 'Paiement Orange Money' : 'Orange Money payment'}
        </h1>
        <p className="text-muted text-sm mb-6">
          {fr
            ? "Page de test locale : elle remplace le portail de l'agrégateur tant que l'intégration réelle n'est pas branchée."
            : "Local test page: it stands in for the aggregator portal until the real integration is wired up."}
        </p>

        <dl className="border border-ligne rounded-xl divide-y divide-ligne mb-6 text-sm">
          <div className="flex justify-between px-4 py-3">
            <dt className="text-muted">{fr ? 'Référence' : 'Reference'}</dt>
            <dd className="font-bold text-ink">{ref || '—'}</dd>
          </div>
          {amount && (
            <div className="flex justify-between px-4 py-3">
              <dt className="text-muted">{fr ? 'Montant' : 'Amount'}</dt>
              <dd className="font-bold text-ink">
                {Number(amount).toLocaleString(fr ? 'fr-FR' : 'en-GB')} FCFA
              </dd>
            </div>
          )}
        </dl>

        {state === 'paid' ? (
          <>
            <p className="rounded-xl bg-vert-clair text-foret font-semibold px-4 py-3 mb-6">
              {fr ? 'Paiement confirmé. Votre analyse est en file de traitement.'
                  : 'Payment confirmed. Your analysis is queued for processing.'}
            </p>
            <Link href={backTo} className="btn btn-vert">
              {fr ? 'Suivre mon analyse' : 'Track my analysis'}
            </Link>
          </>
        ) : (
          <>
            {state === 'error' && (
              <p className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3 mb-4">
                {fr ? "La simulation a échoué. Le backend refuse peut-être les webhooks non signés."
                    : 'The simulation failed. The backend may be rejecting unsigned webhooks.'}
              </p>
            )}
            <div className="flex gap-3 flex-wrap">
              <button className="btn btn-om btn-icon" disabled={!ref || state === 'sending'}
                onClick={() => send('PAID')}>
                <CheckCircle2 size={16} aria-hidden />
                {state === 'sending'
                  ? (fr ? 'Traitement…' : 'Processing…')
                  : (fr ? 'Confirmer le paiement' : 'Confirm payment')}
              </button>
              <button className="btn btn-ghost btn-icon" disabled={!ref || state === 'sending'}
                onClick={() => send('FAILED')}>
                <XCircle size={16} aria-hidden />
                {fr ? 'Simuler un échec' : 'Simulate a failure'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function MockPaymentPage() {
  return (
    <Suspense fallback={<div className="wrap py-16" />}>
      <MockCheckout />
    </Suspense>
  );
}
