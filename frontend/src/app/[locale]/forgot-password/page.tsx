'use client';
import { useState } from 'react';
import { Send } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { authApi } from '@/lib/api';

export default function ForgotPasswordPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';

  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    // The endpoint answers the same way for known and unknown addresses.
    try { await authApi.forgotPassword(email); } catch { /* ignore */ }
    setSent(true);
    setSending(false);
  };

  return (
    <div className="wrap py-16 max-w-lg">
      <div className="card">
        <p className="eyebrow mb-2">{fr ? 'Mot de passe oublié' : 'Forgotten password'}</p>
        <h1 className="text-2xl font-black text-ink mb-2">
          {fr ? 'Réinitialiser mon mot de passe' : 'Reset my password'}
        </h1>

        {sent ? (
          <>
            <p className="rounded-xl bg-vert-clair text-foret font-semibold px-4 py-3 mb-6">
              {fr
                ? 'Si un compte existe pour cette adresse, vous recevrez un lien de réinitialisation. Il expire dans 1 heure.'
                : 'If an account exists for that address, you will receive a reset link. It expires in 1 hour.'}
            </p>
            <Link href={`/${locale}/login`} className="btn btn-vert">
              {fr ? 'Retour à la connexion' : 'Back to login'}
            </Link>
          </>
        ) : (
          <>
            <p className="text-muted mb-6">
              {fr
                ? 'Saisissez l’adresse e-mail de votre compte et nous vous enverrons un lien.'
                : 'Enter your account email address and we will send you a link.'}
            </p>
            <form onSubmit={submit} className="flex flex-col gap-3">
              <label className="text-sm font-bold text-ink" htmlFor="email">
                {fr ? 'Adresse e-mail' : 'Email address'}
              </label>
              <input
                id="email" type="email" required value={email}
                onChange={e => setEmail(e.target.value)}
                className="border border-ligne rounded-xl px-4 py-3"
                placeholder="awa@exemple.bf"
              />
              <button className="btn btn-vert btn-icon self-start mt-2" disabled={sending}>
                <Send size={16} aria-hidden />
                {sending
                  ? (fr ? 'Envoi…' : 'Sending…')
                  : (fr ? 'Envoyer le lien' : 'Send the link')}
              </button>
            </form>
            <p className="mt-6 text-sm">
              <Link href={`/${locale}/login`} className="text-vert font-bold">
                {fr ? '← Retour à la connexion' : '← Back to login'}
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
