'use client';
import { Suspense, useState } from 'react';
import { Save } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { authApi } from '@/lib/api';

function ResetPassword() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const router = useRouter();
  const token = useSearchParams().get('token');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError(fr ? 'Le mot de passe doit faire au moins 8 caractères.'
                  : 'The password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError(fr ? 'Les deux mots de passe ne correspondent pas.'
                  : 'The two passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await authApi.resetPassword(token!, password);
      setDone(true);
      setTimeout(() => router.push(`/${locale}/login`), 2500);
    } catch {
      setError(fr ? 'Ce lien est invalide ou a expiré. Demandez-en un nouveau.'
                  : 'This link is invalid or has expired. Please request a new one.');
    } finally {
      setSaving(false);
    }
  };

  if (!token) {
    return (
      <div className="wrap py-16 max-w-lg">
        <div className="card">
          <h1 className="text-2xl font-black text-ink mb-2">
            {fr ? 'Lien invalide' : 'Invalid link'}
          </h1>
          <p className="text-muted mb-6">
            {fr ? 'Ce lien de réinitialisation est incomplet.'
                : 'This reset link is incomplete.'}
          </p>
          <Link href={`/${locale}/forgot-password`} className="btn btn-vert">
            {fr ? 'Demander un nouveau lien' : 'Request a new link'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap py-16 max-w-lg">
      <div className="card">
        <p className="eyebrow mb-2">{fr ? 'Nouveau mot de passe' : 'New password'}</p>
        <h1 className="text-2xl font-black text-ink mb-6">
          {fr ? 'Choisissez un nouveau mot de passe' : 'Choose a new password'}
        </h1>

        {done ? (
          <p className="rounded-xl bg-vert-clair text-foret font-semibold px-4 py-3">
            {fr ? 'Mot de passe mis à jour. Redirection vers la connexion…'
                : 'Password updated. Redirecting to login…'}
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-3">
            <label className="text-sm font-bold text-ink" htmlFor="password">
              {fr ? 'Nouveau mot de passe' : 'New password'}
            </label>
            <input
              id="password" type="password" required minLength={8} value={password}
              onChange={e => setPassword(e.target.value)}
              className="border border-ligne rounded-xl px-4 py-3"
            />

            <label className="text-sm font-bold text-ink mt-2" htmlFor="confirm">
              {fr ? 'Confirmer le mot de passe' : 'Confirm password'}
            </label>
            <input
              id="confirm" type="password" required minLength={8} value={confirm}
              onChange={e => setConfirm(e.target.value)}
              className="border border-ligne rounded-xl px-4 py-3"
            />

            {error && (
              <p className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3">{error}</p>
            )}

            <button className="btn btn-vert btn-icon self-start mt-2" disabled={saving}>
              <Save size={16} aria-hidden />
              {saving
                ? (fr ? 'Enregistrement…' : 'Saving…')
                : (fr ? 'Mettre à jour' : 'Update password')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="wrap py-16" />}>
      <ResetPassword />
    </Suspense>
  );
}
