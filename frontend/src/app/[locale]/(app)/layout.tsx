'use client';
import { Suspense, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useSession } from '@/lib/session';

/** Paths in this group that belong to a paying customer, not to an administrator. */
const CUSTOMER_SECTIONS = ['dashboard', 'analyses'];

function Spinner() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-green-700 border-t-transparent" />
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, me } = useSession();
  const [, locale = 'fr', section] = pathname.split('/');
  const misplacedAdmin = me?.role === 'ADMIN' && CUSTOMER_SECTIONS.includes(section);

  // The shared session asked the API who we are rather than trusting the ui cookie: it
  // outlives the JWT, so a stale cookie would otherwise render the app with a dead session.
  useEffect(() => {
    if (status === 'anonymous') {
      router.replace(`/${locale}/login?next=${encodeURIComponent(pathname)}`);
    } else if (misplacedAdmin) {
      router.replace(`/${locale}/admin`);
    }
  }, [status, misplacedAdmin, locale, pathname, router]);

  if (status !== 'authenticated' || misplacedAdmin) return <Spinner />;

  // List pages read ?page= with useSearchParams, which needs a Suspense boundary.
  return <Suspense fallback={<Spinner />}>{children}</Suspense>;
}
