'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import { adminApi } from '@/lib/api';
import type { CustomerView, Page } from '@/lib/types';
import Pagination from '@/components/ui/Pagination';
import { usePageParam } from '@/lib/usePageParam';

const PAGE_SIZE = 20;

export default function AdminCustomersPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';

  const [data, setData] = useState<Page<CustomerView> | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = usePageParam();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Search runs server-side (it has to, with paging); debounce the keystrokes.
  useEffect(() => {
    const id = setTimeout(() => {
      if (search.trim() !== query) { setQuery(search.trim()); setPage(0); }
    }, 300);
    return () => clearTimeout(id);
  }, [search, query, setPage]);

  useEffect(() => {
    setLoading(true);
    adminApi.customers({ q: query || undefined, page, size: PAGE_SIZE })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [query, page]);

  const visible = data?.items ?? [];
  const total = data?.totalElements ?? 0;

  return (
    <>
      <h1 className="text-2xl font-black text-ink mb-1">{fr ? 'Clients' : 'Customers'}</h1>
      <p className="text-muted mb-6">
        {fr ? `${total} compte(s) client.` : `${total} customer account(s).`}
      </p>

      <label className="relative block mb-4 w-full max-w-sm">
        <Search size={16} aria-hidden className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search" value={search} onChange={e => setSearch(e.target.value)}
          aria-label={fr ? 'Rechercher' : 'Search'}
          className="border border-ligne rounded-xl pl-10 pr-4 py-3 w-full text-sm"
          placeholder={fr ? 'Rechercher un nom, e-mail ou téléphone…' : 'Search name, email or phone…'}
        />
      </label>

      {error && (
        <p className="rounded-xl bg-[#FDECEC] text-[#B3261E] font-semibold px-4 py-3 mb-4">{error}</p>
      )}

      <div className="card p-0 overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="bg-foret text-white text-left">
              <th className="px-4 py-3 font-bold">{fr ? 'Nom' : 'Name'}</th>
              <th className="px-4 py-3 font-bold">{fr ? 'E-mail' : 'Email'}</th>
              <th className="px-4 py-3 font-bold">{fr ? 'Téléphone' : 'Phone'}</th>
              <th className="px-4 py-3 font-bold">{fr ? 'Analyses' : 'Analyses'}</th>
              <th className="px-4 py-3 font-bold">{fr ? 'Inscrit le' : 'Joined'}</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">…</td></tr>
            )}
            {!loading && visible.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">
                {fr ? 'Aucun client trouvé.' : 'No customer found.'}
              </td></tr>
            )}
            {!loading && visible.map(customer => (
              <tr key={customer.id} className="border-b border-ligne last:border-0">
                <td className="px-4 py-3 font-bold text-ink">{customer.name}</td>
                <td className="px-4 py-3">{customer.email}</td>
                <td className="px-4 py-3 whitespace-nowrap">{customer.phone}</td>
                <td className="px-4 py-3">{customer.analyses}</td>
                <td className="px-4 py-3 text-muted">
                  {new Date(customer.createdAt).toLocaleDateString(fr ? 'fr-FR' : 'en-GB')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination data={data} onChange={setPage} className="mt-3" />
    </>
  );
}
