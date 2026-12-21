'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { authApi } from '@/lib/api';

/** Paths in this group that belong to a paying customer, not to an administrator. */
const CUSTOMER_SECTIONS = ['dashboard', 'analyses'];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const [, locale = 'fr', section] = pathname.split('/');

    // Ask the API who we are rather than trusting the ui cookie: it outlives the JWT,
    // so a stale cookie would otherwise render the app with a dead session.
    authApi.me()
      .then(me => {
        if (me.role === 'ADMIN' && CUSTOMER_SECTIONS.includes(section)) {
          router.replace(`/${locale}/admin`);
          return;
        }
        setReady(true);
      })
      .catch(() => router.replace(`/${locale}/login`));
  }, [pathname, router]);

  if (!ready) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-green-700 border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}
