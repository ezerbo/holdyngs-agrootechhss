'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { adminApi } from '@/lib/api';
import type { CustomerView } from '@/lib/types';

export default function AdminCustomersPage() {
  const locale = usePathname().split('/')[1] || 'fr';
  const fr = locale === 'fr';

  const [customers, setCustomers] = useState<CustomerView[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi.customers()
      .then(setCustomers)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const needle = search.trim().toLowerCase();
  const visible = needle
    ? customers.filter(c =>
        c.name.toLowerCase().includes(needle) ||
        c.email.toLowerCase().includes(needle) ||
        c.phone.includes(needle))
    : customers;

  return (
    <>
      <h1 className="text-2xl font-black text-ink mb-1">{fr ? 'Clients' : 'Customers'}</h1>
      <p className="text-muted mb-6">
        {fr ? `${customers.length} compte(s) client.` : `${customers.length} customer account(s).`}
      </p>

      <input
        value={search} onChange={e => setSearch(e.target.value)}
        className="border border-ligne rounded-xl px-4 py-3 mb-4 w-full max-w-sm text-sm"
        placeholder={fr ? 'Rechercher un nom, e-mail ou téléphone…' : 'Search name, email or phone…'}
      />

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
            {visible.map(customer => (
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
    </>
  );
}
