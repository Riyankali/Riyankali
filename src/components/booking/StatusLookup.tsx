'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  MapPin,
  MessageCircle,
  Printer,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { cn, inr, normalizeMobile } from '@/lib/utils';

interface StatusData {
  id: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
  customer_name: string;
  customer_mobile: string;
  booking_date_label: string;
  start_time_label: string;
  end_time_label: string;
  duration_minutes: number;
  players: number;
  amount_label: string;
  payment_method_label: string;
  payment_status: string;
  owner_approval_time: string | null;
  rejection_reason: string | null;
  created_at: string;
  history: Array<{ action: string; actor: string; notes: string | null; at: string }>;
}

const STATUS_META: Record<StatusData['status'], { label: string; className: string; icon: typeof Clock3; blurb: string }> = {
  PENDING: {
    label: 'Pending approval',
    className: 'badge-pending',
    icon: Clock3,
    blurb: 'Your request is with the turf owner. You will get a WhatsApp confirmation as soon as it is approved.',
  },
  CONFIRMED: {
    label: 'Confirmed',
    className: 'badge-confirmed',
    icon: CheckCircle2,
    blurb: 'Your slot is officially reserved. Please arrive 5–10 minutes before your start time.',
  },
  REJECTED: {
    label: 'Rejected',
    className: 'badge-rejected',
    icon: XCircle,
    blurb: 'This request could not be confirmed. The slot has been released — feel free to book another time.',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'badge-cancelled',
    icon: XCircle,
    blurb: 'This booking was cancelled. The slot has been released.',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'badge-expired',
    icon: Clock3,
    blurb: 'This request was not approved within the approval window, so the slot was released automatically.',
  },
};

/** 10-digit Indian mobile numbers are stored as typed; wa.me needs E.164. */
function toE164(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return /^\d{10}$/.test(d) ? '91' + d : d;
}

function StatusBody() {
  const [id, setId] = useState('');
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<StatusData | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [ownerNumber, setOwnerNumber] = useState('919353397662');

  useEffect(() => {
    fetch('/api/settings/public')
      .then((r) => r.json())
      .then((json) => {
        const num = json?.whatsapp?.owner_number;
        if (typeof num === 'string' && num) setOwnerNumber(num);
      })
      .catch(() => {});
  }, []);

  async function lookup(bookingId: string, phone: string) {
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch('/api/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: bookingId, mobile: phone }),
      });
      const json = await res.json();
      if (res.ok && json.ok) setData(json.booking as StatusData);
      else setError(json.error || 'Could not find that booking.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void lookup(id, mobile);
  }

  const meta = data ? STATUS_META[data.status] : null;

  return (
    <div>
      <form onSubmit={submit} className="glass p-6 sm:p-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Booking ID</label>
            <input
              className="input uppercase"
              placeholder="GKL1001"
              value={id}
              onChange={(e) => setId(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Registered mobile number</label>
            <input
              className="input"
              placeholder="98765 43210"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              inputMode="tel"
              required
            />
          </div>
        </div>
        <button type="submit" disabled={loading} className="btn-primary mt-6 w-full sm:w-auto">
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Checking…
            </>
          ) : (
            <>
              Check status <MessageCircle className="h-4 w-4" />
            </>
          )}
        </button>
        {error && (
          <p className="mt-4 rounded-xl border border-rose-400/40 bg-rose-400/10 p-3.5 text-sm text-rose-300">
            {error}
          </p>
        )}
      </form>

      <div className="mt-4 flex items-center justify-center gap-2 text-xs">
        <button
          onClick={() => setShowHistory((v) => !v)}
          className="font-semibold text-turf-bright hover:underline"
        >
          {showHistory ? 'Hide my bookings' : 'View all my bookings'}
        </button>
        {showHistory && (
          <span className="text-white/35">using the mobile number above</span>
        )}
      </div>

      {showHistory && (
        <div className="mt-4">
          <HistoryList mobile={mobile} onPick={(bid) => void lookup(bid, mobile)} />
        </div>
      )}

      {data && meta && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mt-8"
        >
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-turf-line bg-turf-green/10 px-6 py-5">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-turf-neon">Booking</p>
                <p className="font-display text-3xl font-extrabold text-white">{data.id}</p>
              </div>
              <span className={cn('badge', meta.className)}>
                <meta.icon className="h-3.5 w-3.5" /> {meta.label}
              </span>
            </div>

            <p className="border-b border-turf-line px-6 py-4 text-sm text-white/60">{meta.blurb}</p>

            <dl className="grid divide-y divide-turf-line/70 sm:grid-cols-2 sm:divide-x">
              {[
                [CalendarDays, 'Booking date', data.booking_date_label],
                [Clock3, 'Starting time', data.start_time_label],
                [Clock3, 'Ending time', data.end_time_label],
                [Users, 'Players', String(data.players)],
                [Wallet, 'Amount', data.amount_label],
                [CreditCard, 'Payment', `${data.payment_method_label} · ${data.payment_status}`],
              ].map(([icon, label, value]) => {
                const Icon = icon as typeof CalendarDays;
                return (
                  <div key={label as string} className="flex items-center gap-3 px-6 py-4">
                    <Icon className="h-4 w-4 shrink-0 text-turf-bright" />
                    <span className="text-sm text-white/45">{label as string}</span>
                    <span className="ml-auto text-sm font-semibold text-white">{value as string}</span>
                  </div>
                );
              })}
            </dl>

            {data.rejection_reason && (
              <p className="border-t border-turf-line bg-rose-400/5 px-6 py-3.5 text-sm text-rose-300">
                Reason: {data.rejection_reason}
              </p>
            )}

            {data.history.length > 0 && (
              <div className="border-t border-turf-line px-6 py-5">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/40">History</p>
                <ul className="mt-3 space-y-2">
                  {data.history.map((entry, index) => (
                    <li key={index} className="flex items-center justify-between gap-4 text-sm">
                      <span className="text-white/70">
                        <span className="font-semibold text-turf-bright">{entry.action}</span>
                        {entry.notes ? ` · ${entry.notes}` : ''}
                      </span>
                      <span className="shrink-0 text-xs text-white/35">
                        {new Date(entry.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href={`/receipt/${data.id}?mobile=${data.customer_mobile}`} className="btn-ghost btn-sm">
              <Printer className="h-4 w-4" /> Printable receipt
            </a>
            <a
              href={`https://wa.me/${toE164(ownerNumber)}?text=${encodeURIComponent(`Hi Gully Turf! I need help with booking ${data.id}.`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost btn-sm"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp support
            </a>
            <span className="flex items-center gap-1.5 text-xs text-white/40">
              <MapPin className="h-3.5 w-3.5" /> Gully Turf GKL, Gurmitkal
            </span>
          </div>
        </motion.div>
      )}
    </div>
  );
}

export function StatusLookup() {
  return (
    <Suspense fallback={<div className="glass p-8 text-sm text-white/50">Loading…</div>}>
      <StatusBody />
    </Suspense>
  );
}

interface HistoryItem {
  id: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
  date_label: string;
  start_time_label: string;
  end_time_label: string;
  amount_label: string;
}

function HistoryList({ mobile, onPick }: { mobile: string; onPick: (id: string) => void }) {
  const [rows, setRows] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!normalizeMobile(mobile)) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetch('/api/customer-bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.ok) setRows(data.bookings as HistoryItem[]);
        else setError(data.error || 'Could not load bookings.');
      })
      .catch(() => active && setError('Network error.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [mobile]);

  if (!normalizeMobile(mobile)) {
    return <p className="text-center text-xs text-white/35">Enter your mobile number above to see your bookings.</p>;
  }
  if (loading) {
    return <p className="text-center text-xs text-white/40">Loading your bookings…</p>;
  }
  if (error) {
    return <p className="text-center text-xs text-rose-300">{error}</p>;
  }
  if (rows.length === 0) {
    return <p className="text-center text-xs text-white/40">No bookings found for this number.</p>;
  }
  return (
    <div className="space-y-2">
      {rows.map((b) => {
        const meta = STATUS_META[b.status];
        return (
          <button
            key={b.id}
            onClick={() => onPick(b.id)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-turf-line bg-black/40 px-4 py-3 text-left text-sm transition hover:border-turf-green/50"
          >
            <span>
              <span className="block font-semibold text-turf-bright">{b.id}</span>
              <span className="text-xs text-white/45">
                {b.date_label} · {b.start_time_label} – {b.end_time_label}
              </span>
            </span>
            <span className="text-right">
              <span className="block text-xs font-semibold text-white">{b.amount_label}</span>
              <span className={cn('badge mt-1', meta?.className ?? 'badge-cancelled')}>
                {b.status}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
