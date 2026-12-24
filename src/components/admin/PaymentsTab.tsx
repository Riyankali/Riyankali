'use client';

import { useCallback, useEffect, useState } from 'react';
import { CreditCard, RefreshCw, RotateCcw } from 'lucide-react';
import { Badge, Btn, Card, Empty, PageTitle, Spinner } from './ui';
import { formatTime12, inr } from '@/lib/utils';

type PaymentRow = Record<string, unknown>;

export function PaymentsTab() {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/admin/payments');
    const data = await res.json();
    if (data.ok) setPayments(data.payments);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function refund(id: string) {
    setBusy(id);
    setNotice(null);
    const res = await fetch('/api/admin/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'refund', paymentId: id }),
    });
    const data = await res.json();
    setNotice(data.ok ? 'Refund processed.' : data.error || 'Refund failed.');
    setBusy(null);
    await load();
  }

  const total = payments.filter((p) => p.status === 'PAID').reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <div>
      <PageTitle
        title="Payments"
        subtitle="Razorpay orders, captures, failures and refunds"
        actions={
          <Btn variant="ghost" onClick={load}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Btn>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-[11px] uppercase tracking-widest text-white/45">Collected</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-turf-bright">{inr(total)}</p>
        </Card>
        <Card>
          <p className="text-[11px] uppercase tracking-widest text-white/45">Transactions</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-white">{payments.length}</p>
        </Card>
        <Card>
          <p className="text-[11px] uppercase tracking-widest text-white/45">Refunded</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-rose-300">
            {payments.filter((p) => p.status === 'REFUNDED').length}
          </p>
        </Card>
      </div>

      {notice && (
        <p className="mb-4 rounded-xl border border-turf-line bg-black/40 p-3 text-sm text-white/70">{notice}</p>
      )}

      <Card>
        {loading ? (
          <Spinner label="Loading payments…" />
        ) : payments.length === 0 ? (
          <Empty message="No payment transactions yet." icon={<CreditCard className="h-8 w-8" />} />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Customer</th>
                  <th>Order ID</th>
                  <th>Payment ID</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={String(p.id)}>
                    <td className="font-semibold text-turf-bright">{String(p.booking_id)}</td>
                    <td>
                      <span className="block">{String(p.customer_name ?? '—')}</span>
                      <span className="text-xs text-white/40">
                        {String(p.booking_date ?? '')} {p.start_time ? formatTime12(String(p.start_time)) : ''}
                      </span>
                    </td>
                    <td className="max-w-[140px] truncate text-xs text-white/50">{String(p.order_id ?? '—')}</td>
                    <td className="max-w-[140px] truncate text-xs text-white/50">{String(p.payment_id ?? '—')}</td>
                    <td className="font-semibold">{inr(Number(p.amount))}</td>
                    <td className="text-xs text-white/55">{String(p.method ?? p.provider)}</td>
                    <td><Badge status={String(p.status)} /></td>
                    <td>
                      {p.status === 'PAID' && (
                        <Btn variant="danger" size="sm" disabled={busy === p.id} onClick={() => refund(String(p.id))}>
                          <RotateCcw className="h-3.5 w-3.5" /> Refund
                        </Btn>
                      )}
                    </td>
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
