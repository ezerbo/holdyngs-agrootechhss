'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';

/** Admin area: the API enforces the role, this only keeps the UI honest. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const locale = pathname.split('/')[1] || 'fr';
  const fr = locale === 'fr';
  const router = useRouter();
  const [state, setState] = useState<'checking' | 'ok' | 'denied'>('checking');

  useEffect(() => {
    authApi.me()
      .then(me => setState(me.role === 'ADMIN' ? 'ok' : 'denied'))
      .catch(() => router.replace(`/${locale}/login`));
  }, [locale, router]);

  if (state === 'checking') {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-vert border-t-transparent" />
      </div>
    );
  }

  if (state === 'denied') {
    return (
      <div className="wrap py-16 max-w-lg">
        <div className="card">
          <h1 className="text-2xl font-black text-ink mb-2">
            {fr ? 'Accès réservé' : 'Restricted area'}
          </h1>
          <p className="text-muted mb-6">
            {fr ? "Cette section est réservée aux administrateurs."
                : 'This section is for administrators only.'}
          </p>
          <Link href={`/${locale}/dashboard`} className="btn btn-vert">
            {fr ? 'Retour à mon espace' : 'Back to my dashboard'}
          </Link>
        </div>
      </div>
    );
  }

  const tabs = [
    { href: `/${locale}/admin`, label: fr ? 'Analyses' : 'Analyses' },
    { href: `/${locale}/admin/customers`, label: fr ? 'Clients' : 'Customers' },
    { href: `/${locale}/admin/reference`, label: fr ? 'Données de référence' : 'Reference data' },
    { href: `/${locale}/admin/pricing`, label: fr ? 'Tarification' : 'Pricing' },
  ];

  return (
    <div className="wrap py-10">
      <p className="eyebrow mb-1">{fr ? 'Administration' : 'Administration'}</p>
      <nav className="flex gap-2 flex-wrap mb-8 mt-3">
        {tabs.map(tab => {
          const active = pathname === tab.href;
          return (
            <Link key={tab.href} href={tab.href}
              className={`pick no-underline ${active ? 'on' : ''}`}>
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
