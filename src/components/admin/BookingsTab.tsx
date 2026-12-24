'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Badge, Btn, Card, Empty, Field, PageTitle, Spinner, inputCls } from './ui';
import { cn, formatDateLabel, formatTime12, inr, normalizeMobile } from '@/lib/utils';

type Row = Record<string, unknown>;

interface Detail {
  booking: Row;
  logs: Row[];
  messages: Row[];
  payments: Row[];
}

export function BookingsTab() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ bookings: Row[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (search) params.set('search', search);
    if (status !== 'ALL') params.set('status', status);
    if (date) params.set('date', date);
    try {
      const res = await fetch(`/api/admin/bookings?${params.toString()}`);
      const data = await res.json();
      if (data.ok) setResult({ bookings: data.bookings, total: data.total });
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [search, status, date, page]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function openDetail(id: string) {
    setDetailId(id);
    setDetailLoading(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${id}`);
      const data = await res.json();
      if (data.ok) setDetail(data as Detail);
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function act(body: Record<string, unknown>) {
    if (!detailId) return;
    setActionError(null);
    const res = await fetch(`/api/admin/bookings/${detailId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionError(data.error || 'Action failed.');
      return;
    }
    await openDetail(detailId);
    await load();
  }

  const totalPages = result ? Math.max(1, Math.ceil(result.total / 20)) : 1;

  return (
    <div>
      <PageTitle
        title="Bookings"
        subtitle="Search, approve, reject, cancel and edit bookings"
        actions={
          <>
            <a href="/api/admin/reports?format=csv" className="btn-ghost btn-sm" target="_blank">
              <Download className="h-4 w-4" /> Export CSV
            </a>
            <Btn onClick={() => setShowNew(true)}>
              <CalendarPlus className="h-4 w-4" /> New booking
            </Btn>
          </>
        }
      />

      <Card className="mb-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_160px_170px]">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
            <input
              className={cn(inputCls, 'pl-10')}
              placeholder="Search name, mobile or Booking ID…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className={inputCls}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {['ALL', 'PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'EXPIRED'].map((s) => (
              <option key={s} value={s} className="bg-black">
                {s === 'ALL' ? 'All statuses' : s}
              </option>
            ))}
          </select>
          <input
            type="date"
            className={inputCls}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      <Card>
        {loading ? (
          <Spinner label="Loading bookings…" />
        ) : !result || result.bookings.length === 0 ? (
          <Empty message="No bookings match your filters." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Customer</th>
                    <th>Schedule</th>
                    <th>Players</th>
                    <th>Amount</th>
                    <th>Payment</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.bookings.map((b) => (
                    <tr
                      key={String(b.id)}
                      className="cursor-pointer"
                      onClick={() => openDetail(String(b.id))}
                    >
                      <td>
                        <span className="font-semibold text-turf-bright">{String(b.id)}</span>
                        <span className="block text-xs text-white/35">
                          {new Date(String(b.created_at)).toLocaleString('en-IN')}
                        </span>
                      </td>
                      <td>
                        <span className="block text-white">{String(b.customer_name)}</span>
                        <span className="text-xs text-white/40">+91 {String(b.customer_mobile)}</span>
                      </td>
                      <td>
                        <span className="block">{formatDateLabel(String(b.booking_date))}</span>
                        <span className="text-xs text-white/40">
                          {formatTime12(String(b.start_time))} – {formatTime12(String(b.end_time))}
                        </span>
                      </td>
                      <td>{Number(b.players)}</td>
                      <td className="font-semibold">{inr(Number(b.amount))}</td>
                      <td>
                        <span className="block text-xs text-white/55">
                          {b.payment_method === 'online' ? 'Online' : 'At turf'}
                        </span>
                        <Badge status={String(b.payment_status)} />
                      </td>
                      <td><Badge status={String(b.status)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-white/45">
              <span>{result.total} booking{result.total === 1 ? '' : 's'}</span>
              <div className="flex items-center gap-2">
                <Btn variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Btn>
                <span>
                  {page} / {totalPages}
                </span>
                <Btn variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight className="h-4 w-4" />
                </Btn>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* ------------------------------------------------------ detail panel --- */}
      {detailId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm" onClick={() => setDetailId(null)}>
          <div
            className="h-full w-full max-w-2xl overflow-y-auto border-l border-turf-line bg-turf-deep p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-2xl font-extrabold text-white">
                {detail?.booking ? String(detail.booking.id) : detailId}
              </h2>
              <button onClick={() => setDetailId(null)} className="rounded-full border border-turf-line p-2 text-white/60 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading ? (
              <Spinner label="Loading booking…" />
            ) : detail ? (
              <BookingDetail detail={detail} onAction={act} error={actionError} />
            ) : (
              <Empty message="Could not load booking." />
            )}
          </div>
        </div>
      )}

      {showNew && (
        <NewBookingModal
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function BookingDetail({
  detail,
  onAction,
  error,
}: {
  detail: Detail;
  onAction: (body: Record<string, unknown>) => Promise<void>;
  error: string | null;
}) {
  const b = detail.booking;
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [edit, setEdit] = useState({
    customer_name: String(b.customer_name ?? ''),
    customer_mobile: String(b.customer_mobile ?? ''),
    customer_email: String(b.customer_email ?? ''),
    players: Number(b.players ?? 1),
    notes: String(b.notes ?? ''),
  });
  const [editing, setEditing] = useState(false);

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    await onAction(body);
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge status={String(b.status)} />
        <Badge status={String(b.payment_status)} />
        <span className="text-xs text-white/40">
          Created {new Date(String(b.created_at)).toLocaleString('en-IN')}
        </span>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-300">{error}</p>
      )}

      <Card>
        <h3 className="mb-4 font-display text-lg font-bold text-white">Customer & schedule</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input className={inputCls} disabled={!editing} value={edit.customer_name} onChange={(e) => setEdit((s) => ({ ...s, customer_name: e.target.value }))} />
          </Field>
          <Field label="Mobile">
            <input className={inputCls} disabled={!editing} value={edit.customer_mobile} onChange={(e) => setEdit((s) => ({ ...s, customer_mobile: e.target.value }))} />
          </Field>
          <Field label="Email">
            <input className={inputCls} disabled={!editing} value={edit.customer_email} onChange={(e) => setEdit((s) => ({ ...s, customer_email: e.target.value }))} />
          </Field>
          <Field label="Players">
            <input type="number" min={1} max={30} className={inputCls} disabled={!editing} value={edit.players} onChange={(e) => setEdit((s) => ({ ...s, players: Number(e.target.value) }))} />
          </Field>
          <Field label="Date">
            <input className={inputCls} disabled value={formatDateLabel(String(b.booking_date))} />
          </Field>
          <Field label="Time">
            <input className={inputCls} disabled value={`${formatTime12(String(b.start_time))} – ${formatTime12(String(b.end_time))}`} />
          </Field>
          <Field label="Amount">
            <input className={inputCls} disabled value={inr(Number(b.amount))} />
          </Field>
          <Field label="Payment method">
            <input className={inputCls} disabled value={b.payment_method === 'online' ? 'Pay Online' : 'Pay at Turf'} />
          </Field>
        </div>
        <div className="mt-5 flex gap-2">
          {editing ? (
            <>
              <Btn
                disabled={busy}
                onClick={() => {
                  void run({
                    action: 'edit',
                    customer_name: edit.customer_name,
                    customer_mobile: edit.customer_mobile,
                    customer_email: edit.customer_email || null,
                    players: edit.players,
                    notes: edit.notes,
                  });
                  setEditing(false);
                }}
              >
                Save changes
              </Btn>
              <Btn variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Btn>
            </>
          ) : (
            <Btn variant="ghost" onClick={() => setEditing(true)}>Edit details</Btn>
          )}
        </div>
      </Card>

      <Card>
        <h3 className="mb-4 font-display text-lg font-bold text-white">Actions</h3>
        <div className="flex flex-wrap gap-2">
          {b.status === 'PENDING' && (
            <>
              <Btn disabled={busy} onClick={() => run({ action: 'approve' })}>
                <MessageCircle className="h-4 w-4" /> Approve & notify
              </Btn>
              <Btn variant="danger" disabled={busy} onClick={() => run({ action: 'reject', reason })}>
                Reject
              </Btn>
            </>
          )}
          {b.status === 'CONFIRMED' && (
            <Btn variant="danger" disabled={busy} onClick={() => run({ action: 'cancel', reason })}>
              Cancel booking
            </Btn>
          )}
          <Btn variant="subtle" disabled={busy} onClick={() => run({ action: 'resend_confirmation' })}>
            Resend customer confirmation
          </Btn>
          <Btn variant="subtle" disabled={busy} onClick={() => run({ action: 'resend_owner_notification' })}>
            Resend owner notification
          </Btn>
          {detail.payments.length > 0 && (
            <Btn
              variant="danger"
              disabled={busy}
              onClick={() => run({ action: 'refund', paymentId: String(detail.payments[0].id) })}
            >
              Refund payment
            </Btn>
          )}
        </div>
        <div className="mt-4">
          <Field label="Rejection / cancellation reason (optional)">
            <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Slot needed for a tournament" />
          </Field>
        </div>
      </Card>

      <Card>
        <h3 className="mb-4 font-display text-lg font-bold text-white">WhatsApp messages</h3>
        {detail.messages.length === 0 ? (
          <Empty message="No messages for this booking." />
        ) : (
          <div className="space-y-3">
            {detail.messages.map((m) => (
              <div key={String(m.id)} className="rounded-xl border border-turf-line bg-black/30 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white/70">
                    {String(m.direction)} · {String(m.message_type)}
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge status={String(m.status)} />
                    <Btn variant="ghost" size="sm" onClick={() => run({ action: 'resend_message', messageId: String(m.id) })}>
                      <RefreshCw className="h-3.5 w-3.5" /> Resend
                    </Btn>
                  </div>
                </div>
                <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-xs text-white/55">{String(m.body)}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="mb-4 font-display text-lg font-bold text-white">Approval history</h3>
        {detail.logs.length === 0 ? (
          <Empty message="No history yet." />
        ) : (
          <ul className="space-y-2 text-sm">
            {detail.logs.map((l) => (
              <li key={String(l.id)} className="flex items-center justify-between gap-3">
                <span className="text-white/70">
                  <span className="font-semibold text-turf-bright">{String(l.action)}</span>
                  {l.notes ? ` · ${String(l.notes)}` : ''}
                  {l.actor ? ` · ${String(l.actor)}` : ''}
                </span>
                <span className="shrink-0 text-xs text-white/35">{new Date(String(l.created_at)).toLocaleString('en-IN')}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function NewBookingModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Array<Record<string, unknown>>>([]);
  const [form, setForm] = useState({ startTime: '', name: '', mobile: '', players: 10, paymentMethod: 'turf', status: 'PENDING' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!date) return;
    fetch(`/api/admin/slots?date=${date}`)
      .then((r) => r.json())
      .then((d) => setSlots(d.ok ? d.slots : []));
  }, [date]);

  async function submit() {
    setBusy(true);
    setError(null);
    const slot = slots.find((s) => s.start_time === form.startTime);
    if (!slot) {
      setError('Pick an available slot.');
      setBusy(false);
      return;
    }
    const res = await fetch('/api/admin/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date,
        slotId: slot.id,
        name: form.name,
        mobile: form.mobile,
        players: form.players,
        paymentMethod: form.paymentMethod,
        status: form.status,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (res.ok && data.ok) onCreated();
    else setError(data.error || 'Could not create booking.');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="glass max-h-[90vh] w-full max-w-lg overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h3 className="font-display text-xl font-extrabold text-white">Add manual booking</h3>
          <button onClick={onClose} className="rounded-full border border-turf-line p-2 text-white/60">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Slot">
            <select className={inputCls} value={form.startTime} onChange={(e) => setForm((s) => ({ ...s, startTime: e.target.value }))}>
              <option value="" className="bg-black">Select slot</option>
              {slots.map((s) => (
                <option key={String(s.id)} value={String(s.start_time)} disabled={!s.available} className="bg-black">
                  {formatTime12(String(s.start_time))} – {formatTime12(String(s.end_time))} {s.available ? '' : `(${String(s.reason)})`}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Customer name">
            <input className={inputCls} value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} />
          </Field>
          <Field label="Mobile">
            <input className={inputCls} value={form.mobile} onChange={(e) => setForm((s) => ({ ...s, mobile: e.target.value }))} />
          </Field>
          <Field label="Players">
            <input type="number" min={1} max={30} className={inputCls} value={form.players} onChange={(e) => setForm((s) => ({ ...s, players: Number(e.target.value) }))} />
          </Field>
          <Field label="Payment">
            <select className={inputCls} value={form.paymentMethod} onChange={(e) => setForm((s) => ({ ...s, paymentMethod: e.target.value }))}>
              <option value="turf" className="bg-black">Pay at turf</option>
              <option value="online" className="bg-black">Pay online</option>
            </select>
          </Field>
          <Field label="Status">
            <select className={inputCls} value={form.status} onChange={(e) => setForm((s) => ({ ...s, status: e.target.value }))}>
              <option value="PENDING" className="bg-black">Pending</option>
              <option value="CONFIRMED" className="bg-black">Confirmed</option>
            </select>
          </Field>
        </div>
        {error && <p className="mt-4 rounded-xl border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-300">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn onClick={submit} disabled={busy || !form.name || !normalizeMobile(form.mobile) || !form.startTime}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Create booking
          </Btn>
        </div>
      </div>
    </div>
  );
}
