'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { LogIn } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Only same-site paths: "/fr/..." yes, "//evil.com" or "https://..." no. */
function safeNext(raw: string | null): string | null {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : null;
}

export default function LoginPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const router = useRouter();
  const { refresh } = useSession();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const auth = await authApi.login(form.email, form.password);
      await refresh();
      // Back to where a signed-out visitor was heading (e.g. a report link), if it's ours.
      const next = safeNext(new URLSearchParams(window.location.search).get('next'));
      // Admins run the service, they don't buy analyses — send them to the back office.
      router.push(next ?? (auth.role === 'ADMIN' ? `/${locale}/admin` : `/${locale}/dashboard`));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (fr ? 'Connexion échouée' : 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="card w-full max-w-sm">
        <p className="eyebrow mb-1">{fr ? 'Connexion' : 'Login'}</p>
        <h1 className="text-2xl font-black text-ink mb-7">
          {fr ? 'Bon retour !' : 'Welcome back!'}
        </h1>

        <form onSubmit={submit} className="space-y-4">
          {error && (
            <p className="text-[#B3261E] text-sm bg-[#FDECEC] border border-[#f5c6c4] px-4 py-3 rounded-xl">{error}</p>
          )}

          <Field label={fr ? 'E-mail' : 'Email'} type="email" value={form.email}
            onChange={v => setForm(f => ({ ...f, email: v }))} />

          <Field label={fr ? 'Mot de passe' : 'Password'} type="password" value={form.password}
            onChange={v => setForm(f => ({ ...f, password: v }))} />

          <p className="text-right -mt-1">
            <Link href={`/${locale}/forgot-password`}
              className="text-sm text-vert font-bold hover:underline">
              {fr ? 'Mot de passe oublié ?' : 'Forgotten password?'}
            </Link>
          </p>

          <button type="submit" disabled={loading}
            className="btn btn-vert btn-icon justify-center w-full disabled:opacity-50">
            <LogIn size={16} aria-hidden /> {loading ? '…' : (fr ? 'Se connecter' : 'Sign in')}
          </button>
        </form>

        <p className="text-center text-sm text-muted mt-6">
          {fr ? 'Pas encore de compte ?' : "Don't have an account?"}{' '}
          <Link href={`/${locale}/register`} className="text-vert font-bold hover:underline">
            {fr ? "S'inscrire" : 'Register'}
          </Link>
        </p>
      </div>
    </div>
  );
}

function Field({ label, type, value, onChange }: {
  label: string; type: string; value: string; onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-sm font-bold text-ink mb-1">{label}</label>
      <input
        type={type} required value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full border border-ligne rounded-xl px-3 py-2.5 text-sm focus:border-vert"
      />
    </div>
  );
}
