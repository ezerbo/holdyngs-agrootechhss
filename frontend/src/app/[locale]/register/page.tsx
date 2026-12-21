'use client';
import Link from 'next/link';
import { UserPlus } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { authApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import { toE164 } from '@/lib/phone';

const COUNTRY_CODES = [
  { code: '+226', flag: '🇧🇫', name: 'Burkina Faso' },
  { code: '+225', flag: '🇨🇮', name: "Côte d'Ivoire" },
  { code: '+223', flag: '🇲🇱', name: 'Mali' },
  { code: '+227', flag: '🇳🇪', name: 'Niger' },
  { code: '+221', flag: '🇸🇳', name: 'Sénégal' },
  { code: '+229', flag: '🇧🇯', name: 'Bénin' },
  { code: '+228', flag: '🇹🇬', name: 'Togo' },
  { code: '+237', flag: '🇨🇲', name: 'Cameroun' },
  { code: '+233', flag: '🇬🇭', name: 'Ghana' },
  { code: '+234', flag: '🇳🇬', name: 'Nigeria' },
];

export default function RegisterPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const router = useRouter();
  const { refresh } = useSession();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [dialCode, setDialCode] = useState('+226');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const phone = toE164(dialCode, form.phone);
      await authApi.register({ ...form, phone, preferredLocale: locale });
      await refresh();
      router.push(`/${locale}/dashboard`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (fr ? 'Inscription échouée' : 'Registration failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="card w-full max-w-sm">
        <p className="eyebrow mb-1">{fr ? 'Bienvenue' : 'Welcome'}</p>
        <h1 className="text-2xl font-black text-ink mb-7">
          {fr ? 'Créer un compte' : 'Create an account'}
        </h1>

        <form onSubmit={submit} className="space-y-4">
          {error && (
            <p className="text-[#B3261E] text-sm bg-[#FDECEC] border border-[#f5c6c4] px-4 py-3 rounded-xl">{error}</p>
          )}

          <div>
            <label className="block text-sm font-bold text-ink mb-1">
              {fr ? 'Nom complet' : 'Full name'}
            </label>
            <input type="text" required value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className="w-full border border-ligne rounded-xl px-3 py-2.5 text-sm focus:border-vert" />
          </div>

          <div>
            <label className="block text-sm font-bold text-ink mb-1">E-mail</label>
            <input type="email" required value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              className="w-full border border-ligne rounded-xl px-3 py-2.5 text-sm focus:border-vert" />
          </div>

          <div>
            <label className="block text-sm font-bold text-ink mb-1">
              {fr ? 'Téléphone' : 'Phone'}
            </label>
            <div className="flex gap-2">
              <select
                value={dialCode}
                onChange={e => setDialCode(e.target.value)}
                className="border border-ligne rounded-xl px-2 py-2.5 text-sm focus:border-vert shrink-0 w-[5.5rem]"
              >
                {COUNTRY_CODES.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code}
                  </option>
                ))}
              </select>
              <input
                type="tel" required value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                placeholder="XX XX XX XX"
                className="flex-1 border border-ligne rounded-xl px-3 py-2.5 text-sm focus:border-vert"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-ink mb-1">
              {fr ? 'Mot de passe' : 'Password'}
            </label>
            <input type="password" required minLength={8} value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
              className="w-full border border-ligne rounded-xl px-3 py-2.5 text-sm focus:border-vert" />
          </div>

          <button type="submit" disabled={loading}
            className="btn btn-vert btn-icon justify-center w-full disabled:opacity-50">
            <UserPlus size={16} aria-hidden /> {loading ? '…' : (fr ? "S'inscrire" : 'Create account')}
          </button>
        </form>

        <p className="text-center text-sm text-muted mt-6">
          {fr ? 'Déjà un compte ?' : 'Already have an account?'}{' '}
          <Link href={`/${locale}/login`} className="text-vert font-bold hover:underline">
            {fr ? 'Se connecter' : 'Sign in'}
          </Link>
        </p>
      </div>
    </div>
  );
}
