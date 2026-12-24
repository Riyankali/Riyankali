'use client';

import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  MessageCircle,
  Phone,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Badge, Card, Empty, PageTitle, Spinner, Stat } from './ui';
import { formatTime12, inr, todayYmd } from '@/lib/utils';

interface Dashboard {
  stats: {
    total_bookings: number;
    todays_bookings: number;
    pending_bookings: number;
    confirmed_bookings: number;
    rejected_bookings: number;
    cancelled_bookings: number;
    expired_bookings: number;
    total_revenue: number;
    collected_revenue: number;
    pending_amount: number;
    player_count_today: number;
  };
  recent_bookings: Array<Record<string, unknown>>;
  todays_slots: Array<Record<string, unknown>>;
  whatsapp_recent: Array<Record<string, unknown>>;
  approval_recent: Array<Record<string, unknown>>;
  integrations: Record<string, unknown>;
}

export function OverviewTab({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetch('/api/admin/dashboard')
      .then((r) => r.json())
      .then((d) => (d.ok ? setData(d) : setError(d.error || 'Failed to load.')))
      .catch(() => setError('Network error.'));
  }

  useEffect(load, []);

  if (error) return <Empty message={error} />;
  if (!data) return <Spinner label="Loading dashboard…" />;

  const { stats } = data;
  const openSlots = (data.todays_slots as Array<{ available: boolean }>).filter((s) => s.available).length;

  return (
    <div>
      <PageTitle
        title="Dashboard"
        subtitle={`Today · ${todayYmd()} · ${openSlots} open slot${openSlots === 1 ? '' : 's'} remaining`}
        actions={
          <>
            <button className="btn-primary btn-sm" onClick={() => onNavigate('bookings')}>
              <CalendarDays className="h-4 w-4" /> Manage bookings
            </button>
            <button className="btn-ghost btn-sm" onClick={load}>
              Refresh
            </button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total bookings" value={stats.total_bookings} icon={<CalendarDays className="h-4 w-4" />} />
        <Stat label="Today" value={stats.todays_bookings} hint={`${stats.player_count_today} players`} icon={<Users className="h-4 w-4" />} tone="white" />
        <Stat label="Pending" value={stats.pending_bookings} icon={<Clock3 className="h-4 w-4" />} tone="amber" />
        <Stat label="Confirmed" value={stats.confirmed_bookings} icon={<CheckCircle2 className="h-4 w-4" />} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total revenue" value={inr(stats.total_revenue)} hint="Confirmed bookings" icon={<Wallet className="h-4 w-4" />} />
        <Stat label="Collected" value={inr(stats.collected_revenue)} hint="Online payments received" icon={<CreditCard className="h-4 w-4" />} tone="white" />
        <Stat label="To collect" value={inr(stats.pending_amount)} hint="Pay at turf" icon={<Wallet className="h-4 w-4" />} tone="amber" />
        <Stat label="Rejected / cancelled" value={stats.rejected_bookings + stats.cancelled_bookings} icon={<XCircle className="h-4 w-4" />} tone="rose" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white">Recent bookings</h3>
            <button onClick={() => onNavigate('bookings')} className="text-xs font-semibold text-turf-bright hover:underline">
              View all
            </button>
          </div>
          {data.recent_bookings.length === 0 ? (
            <Empty message="No bookings yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent_bookings.map((b) => (
                    <tr key={String(b.id)}>
                      <td className="font-semibold text-turf-bright">{String(b.id)}</td>
                      <td>
                        <span className="block text-white">{String(b.customer_name)}</span>
                        <span className="text-xs text-white/40">+91 {String(b.customer_mobile)}</span>
                      </td>
                      <td>{String(b.booking_date)}</td>
                      <td>{formatTime12(String(b.start_time))}</td>
                      <td className="font-semibold">{inr(Number(b.amount))}</td>
                      <td><Badge status={String(b.status)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white">Today&apos;s slots</h3>
            <button onClick={() => onNavigate('slots')} className="text-xs font-semibold text-turf-bright hover:underline">
              Manage
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {data.todays_slots.map((s) => (
              <div
                key={String(s.id)}
                className={
                  'rounded-lg border px-2 py-2 text-center text-xs ' +
                  (s.available
                    ? 'border-turf-green/40 bg-turf-green/10 text-turf-bright'
                    : 'border-turf-line bg-black/40 text-white/35')
                }
              >
                <span className="block font-bold">{formatTime12(String(s.start_time))}</span>
                <span className="text-[10px] uppercase">{s.available ? 'open' : String(s.reason)}</span>
              </div>
            ))}
          </div>

          <h3 className="mb-3 mt-6 font-display text-lg font-bold text-white">WhatsApp</h3>
          <div className="space-y-3">
            {data.whatsapp_recent.length === 0 && <Empty message="No messages yet." />}
            {data.whatsapp_recent.slice(0, 4).map((m) => (
              <div key={String(m.id)} className="rounded-xl border border-turf-line bg-black/30 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white/70">{String(m.message_type)}</span>
                  <Badge status={String(m.status)} />
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-white/50">{String(m.body)}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <h3 className="mb-4 font-display text-lg font-bold text-white">Integrations</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              name: 'WhatsApp Business API',
              ok: data.integrations.whatsapp_configured === true,
              detail: data.integrations.whatsapp === 'meta' ? 'Live Meta Cloud API' : 'Local simulation mode',
              icon: <MessageCircle className="h-4 w-4" />,
              tab: 'whatsapp',
            },
            {
              name: 'Razorpay payments',
              ok: data.integrations.payments === 'live',
              detail: data.integrations.payments === 'live' ? 'Live keys configured' : 'Test mode (no keys)',
              icon: <CreditCard className="h-4 w-4" />,
              tab: 'payments',
            },
            {
              name: 'Database',
              ok: true,
              detail: String(data.integrations.database).toUpperCase(),
              icon: <Users className="h-4 w-4" />,
              tab: 'settings',
            },
            {
              name: 'Owner WhatsApp',
              ok: true,
              detail: (() => {
                const raw = String(data.integrations.owner_number ?? '');
                return /^\d{12}$/.test(raw)
                  ? `+${raw.slice(0, 2)} ${raw.slice(2)}`
                  : 'Not set';
              })(),
              icon: <Phone className="h-4 w-4" />,
              tab: 'whatsapp',
            },
          ].map((item) => (
            <button
              key={item.name}
              onClick={() => onNavigate(item.tab)}
              className="rounded-xl border border-turf-line bg-black/30 p-4 text-left transition hover:border-turf-green/50"
            >
              <div className="flex items-center gap-2">
                <span className="text-turf-bright">{item.icon}</span>
                <span className="text-sm font-semibold text-white">{item.name}</span>
              </div>
              <p className="mt-2 text-xs text-white/50">{item.detail}</p>
              <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-turf-bright">
                {item.ok ? 'Connected' : 'Setup needed'}
              </p>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
