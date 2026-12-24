'use client';

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Card, Empty, PageTitle, Spinner, inputCls } from './ui';
import { inr } from '@/lib/utils';

type CustomerRow = Record<string, unknown>;

export function CustomersTab() {
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetch(`/api/admin/customers?search=${encodeURIComponent(search)}`)
        .then((r) => r.json())
        .then((d) => {
          if (d.ok) setRows(d.customers);
          setLoading(false);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <div>
      <PageTitle title="Customers" subtitle="Everyone who has booked at the turf" />
      <Card className="mb-5">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input
            className={inputCls + ' pl-10'}
            placeholder="Search by name or mobile…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </Card>
      <Card>
        {loading ? (
          <Spinner label="Loading customers…" />
        ) : rows.length === 0 ? (
          <Empty message="No customers found." />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>Email</th>
                  <th>Bookings</th>
                  <th>Confirmed spend</th>
                  <th>Last booking</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={String(c.id)}>
                    <td className="font-semibold text-white">{String(c.name)}</td>
                    <td>+91 {String(c.mobile)}</td>
                    <td className="text-white/50">{String(c.email ?? '—')}</td>
                    <td>{Number(c.bookings)}</td>
                    <td className="font-semibold text-turf-bright">{inr(Number(c.spent ?? 0))}</td>
                    <td className="text-xs text-white/40">{c.last_booking_at ? String(c.last_booking_at).slice(0, 10) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
