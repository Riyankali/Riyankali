'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Card, Empty, Field, PageTitle, Spinner, Stat, Btn, inputCls } from './ui';
import { addDaysYmd, formatDateLabel, inr, todayYmd } from '@/lib/utils';

interface Report {
  from: string;
  to: string;
  total: number;
  count: number;
  paid: number;
  total_label: string;
  paid_label: string;
  byDay: Array<{ date: string; label: string; count: number; amount: number; paid: number }>;
  byStatus: Array<{ status: string; count: number; amount: number }>;
  byPaymentMethod: Array<{ method: string; count: number; amount: number }>;
}

export function ReportsTab() {
  const [from, setFrom] = useState(addDaysYmd(todayYmd(), -6));
  const [to, setTo] = useState(todayYmd());
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/admin/reports?from=${from}&to=${to}`);
    const data = await res.json();
    if (data.ok) setReport(data.report);
    setLoading(false);
  }

  return (
    <div>
      <PageTitle
        title="Reports"
        subtitle="Daily and monthly revenue, booking mix and exports"
        actions={
          <a href={`/api/admin/reports?from=${from}&to=${to}&format=csv`} target="_blank" className="btn-ghost btn-sm">
            <Download className="h-4 w-4" /> Export CSV
          </a>
        }
      />

      <Card className="mb-5">
        <div className="grid gap-3 sm:grid-cols-[170px_170px_auto]">
          <Field label="From">
            <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <Btn onClick={load} disabled={loading || !from || !to}>
              {loading ? 'Loading…' : 'Generate report'}
            </Btn>
          </div>
        </div>
      </Card>

      {!report ? (
        <Empty message="Choose a date range and generate a report." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Bookings" value={report.count} />
            <Stat label="Revenue" value={report.total_label} hint="All bookings in range" />
            <Stat label="Collected online" value={report.paid_label} tone="white" />
            <Stat label="Collection rate" value={report.total ? Math.round((report.paid / report.total) * 100) + '%' : '—'} tone="amber" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <Card>
              <h3 className="mb-4 font-display text-lg font-bold text-white">Daily revenue</h3>
              {report.byDay.length === 0 ? (
                <Empty message="No bookings in this range." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Bookings</th>
                        <th>Revenue</th>
                        <th>Collected</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byDay.map((day) => (
                        <tr key={day.date}>
                          <td>{day.label}</td>
                          <td>{day.count}</td>
                          <td className="font-semibold">{inr(day.amount)}</td>
                          <td className="text-turf-bright">{inr(day.paid)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <div className="space-y-6">
              <Card>
                <h3 className="mb-4 font-display text-lg font-bold text-white">By status</h3>
                <div className="space-y-3">
                  {report.byStatus.map((row) => (
                    <div key={row.status} className="flex items-center justify-between text-sm">
                      <span className="text-white/60">{row.status}</span>
                      <span className="font-semibold text-white">
                        {row.count} · {inr(row.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
              <Card>
                <h3 className="mb-4 font-display text-lg font-bold text-white">By payment</h3>
                <div className="space-y-3">
                  {report.byPaymentMethod.map((row) => (
                    <div key={row.method} className="flex items-center justify-between text-sm">
                      <span className="text-white/60">
                        {row.method === 'online' ? 'Pay online' : 'Pay at turf'}
                      </span>
                      <span className="font-semibold text-white">
                        {row.count} · {inr(row.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
