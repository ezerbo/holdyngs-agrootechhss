'use client';
import { Suspense, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { authApi } from '@/lib/api';

type State = 'checking' | 'ok' | 'failed' | 'missing';

function VerifyEmail() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const token = useSearchParams().get('token');

  const [state, setState] = useState<State>('checking');
  const [email, setEmail] = useState('');
  const [resent, setResent] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) { setState('missing'); return; }
    authApi.verifyEmail(token)
      .then(() => setState('ok'))
      .catch(() => setState('failed'));
  }, [token]);

  const resend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResending(true);
    // Always reports success: the API deliberately does not reveal who has an account.
    try { await authApi.resendVerification(email); } catch { /* ignore */ }
    setResent(true);
    setResending(false);
  };

  return (
    <div className="wrap py-16 max-w-lg">
      <div className="card">
        <p className="eyebrow mb-2">{fr ? 'Vérification' : 'Verification'}</p>

        {state === 'checking' && (
          <>
            <h1 className="text-2xl font-black text-ink mb-2">
              {fr ? 'Vérification en cours…' : 'Checking your link…'}
            </h1>
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-vert border-t-transparent mt-4" />
          </>
        )}

        {state === 'ok' && (
          <>
            <h1 className="text-2xl font-black text-ink mb-2">
              {fr ? 'Adresse confirmée ✓' : 'Email confirmed ✓'}
            </h1>
            <p className="text-muted mb-6">
              {fr
                ? 'Votre compte est vérifié. Vous pouvez maintenant lancer une analyse de sol.'
                : 'Your account is verified. You can now launch a soil analysis.'}
            </p>
            <Link href={`/${locale}/analyses/new`} className="btn btn-vert">
              {fr ? 'Analyser mon terrain' : 'Analyse my land'}
            </Link>
          </>
        )}

        {(state === 'failed' || state === 'missing') && (
          <>
            <h1 className="text-2xl font-black text-ink mb-2">
              {fr ? 'Lien invalide ou expiré' : 'Invalid or expired link'}
            </h1>
            <p className="text-muted mb-6">
              {fr
                ? "Ce lien de confirmation n'est plus valable. Saisissez votre adresse pour en recevoir un nouveau."
                : 'This confirmation link is no longer valid. Enter your address to get a new one.'}
            </p>

            {resent ? (
              <p className="rounded-xl bg-vert-clair text-foret font-semibold px-4 py-3">
                {fr
                  ? 'Si un compte existe pour cette adresse, un nouveau lien vient d’être envoyé.'
                  : 'If an account exists for that address, a new link has just been sent.'}
              </p>
            ) : (
              <form onSubmit={resend} className="flex flex-col gap-3">
                <label className="text-sm font-bold text-ink" htmlFor="email">
                  {fr ? 'Adresse e-mail' : 'Email address'}
                </label>
                <input
                  id="email" type="email" required value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="border border-ligne rounded-xl px-4 py-3"
                  placeholder="awa@exemple.bf"
                />
                <button className="btn btn-vert btn-icon self-start" disabled={resending}>
                  <Send size={16} aria-hidden />
                  {resending
                    ? (fr ? 'Envoi…' : 'Sending…')
                    : (fr ? 'Renvoyer le lien' : 'Resend the link')}
                </button>
              </form>
            )}
          </>
        )}

        <p className="mt-6 text-sm">
          <Link href={`/${locale}/login`} className="text-vert font-bold">
            {fr ? '← Retour à la connexion' : '← Back to login'}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="wrap py-16" />}>
      <VerifyEmail />
    </Suspense>
  );
}
