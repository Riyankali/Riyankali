'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  Loader2,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import type { Booking, Settings, SlotAvailability } from '@/lib/types';
import {
  addDaysYmd,
  addHoursToTime,
  cn,
  formatDateLabel,
  formatTime12,
  inr,
  normalizeMobile,
  timeInRange,
  timeToMinutes,
} from '@/lib/utils';
import { PaymentModal, type PaymentSession } from './PaymentModal';

type Step = 'date' | 'slot' | 'details' | 'payment' | 'summary' | 'success';

const STEPS: Array<{ id: Step; label: string }> = [
  { id: 'date', label: 'Date' },
  { id: 'slot', label: 'Slot' },
  { id: 'details', label: 'Details' },
  { id: 'payment', label: 'Payment' },
  { id: 'summary', label: 'Confirm' },
];

function priceForStart(settings: Settings, start: string): number {
  const t = settings.timing;
  return timeInRange(start, t.morning_start, t.morning_end)
    ? settings.pricing.morning
    : settings.pricing.night;
}

function dayLabel(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
    day: dt.getUTCDate(),
    month: dt.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }),
  };
}

export function BookingWizard({ settings, today }: { settings: Settings; today: string }) {
  const [step, setStep] = useState<Step>('date');
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<SlotAvailability[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [slot, setSlot] = useState<SlotAvailability | null>(null);
  const [form, setForm] = useState({ name: '', mobile: '', email: '', players: 10 });
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'turf'>('online');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [paymentSession, setPaymentSession] = useState<PaymentSession | null>(null);
  const [showPayment, setShowPayment] = useState(false);

  const days = useMemo(
    () => Array.from({ length: settings.booking.max_days_ahead }, (_, i) => addDaysYmd(today, i)),
    [settings.booking.max_days_ahead, today],
  );

  useEffect(() => {
    let active = true;
    setLoadingSlots(true);
    setSlotError(null);
    fetch(`/api/slots?date=${date}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.ok) setSlots(data.slots);
        else setSlotError(data.error || 'Could not load slots.');
      })
      .catch(() => active && setSlotError('Network error while loading slots.'))
      .finally(() => active && setLoadingSlots(false));
    return () => {
      active = false;
    };
  }, [date]);

  useEffect(() => {
    if (booking && booking.payment_method === 'online' && booking.payment_status !== 'PAID') {
      void createOrder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?.id]);

  async function createOrder() {
    if (!booking) return;
    try {
      const res = await fetch('/api/payments/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId: booking.id }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setPaymentSession(data as PaymentSession);
        setShowPayment(true);
      }
    } catch {
      /* user can retry from the success screen */
    }
  }

  const amount = slot ? priceForStart(settings, slot.start_time) : 0;
  const endTime = slot ? addHoursToTime(slot.start_time, (settings.timing.slot_duration_minutes || 60) / 60) : '';

  const morningSlots = slots.filter((s) =>
    timeInRange(s.start_time, settings.timing.morning_start, settings.timing.morning_end),
  );
  const nightSlots = slots.filter(
    (s) => !timeInRange(s.start_time, settings.timing.morning_start, settings.timing.morning_end),
  );

  const mobileValid = Boolean(normalizeMobile(form.mobile));
  const detailsValid =
    form.name.trim().length >= 2 &&
    mobileValid &&
    form.players >= settings.booking.min_players &&
    form.players <= settings.booking.max_players &&
    (!form.email || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email));

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  function goTo(next: Step) {
    setError(null);
    setStep(next);
  }

  /** Re-check live availability right before the summary so a slot taken in the
   *  meantime is caught here instead of failing the submit. */
  async function goToSummary() {
    if (!slot) return;
    setError(null);
    try {
      const res = await fetch(`/api/slots?date=${date}`);
      const data = await res.json();
      if (data.ok) {
        setSlots(data.slots);
        const fresh = data.slots.find(
          (s: SlotAvailability) => s.id === slot.id || s.start_time === slot.start_time,
        );
        if (fresh) {
          setSlot(fresh);
          if (!fresh.available) {
            setError(
              fresh.reason === 'blocked'
                ? 'This slot was just blocked by the turf. Please pick another time.'
                : fresh.reason === 'booked'
                  ? 'Sorry, this slot was just booked by someone else. Please pick another time.'
                  : 'This slot is no longer available. Please pick another time.',
            );
            setStep('slot');
            return;
          }
        }
      }
    } catch {
      /* fall through to the summary; the server re-validates on submit */
    }
    setStep('summary');
  }

  async function submit() {
    if (!slot || !detailsValid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          slotId: slot.id,
          startTime: slot.start_time,
          name: form.name.trim(),
          mobile: form.mobile.trim(),
          email: form.email.trim() || null,
          players: Number(form.players),
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setBooking(data.booking as Booking);
        setStep('success');
      } else {
        setError(data.error || 'Booking failed. Please try another slot.');
        if (data.code === 'slot_unavailable') {
          setLoadingSlots(true);
          fetch(`/api/slots?date=${date}`)
            .then((r) => r.json())
            .then((d) => d.ok && setSlots(d.slots))
            .finally(() => setLoadingSlots(false));
        }
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setStep('date');
    setSlot(null);
    setBooking(null);
    setPaymentSession(null);
    setShowPayment(false);
    setForm({ name: '', mobile: '', email: '', players: 10 });
    setPaymentMethod('online');
    setError(null);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      {/* ------------------------------------------------------------ main --- */}
      <div className="glass relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-turf-green/10 blur-3xl" />

        {/* progress */}
        {step !== 'success' && (
          <div className="mb-8 flex items-center gap-2 overflow-x-auto pb-1">
            {STEPS.map((s, index) => (
              <div key={s.id} className="flex shrink-0 items-center gap-2">
                <span
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold',
                    index < stepIndex
                      ? 'border-turf-green bg-turf-green text-black'
                      : index === stepIndex
                        ? 'border-turf-green/70 bg-turf-green/15 text-turf-bright'
                        : 'border-turf-line text-white/35',
                  )}
                >
                  {index < stepIndex ? <Check className="h-3.5 w-3.5" /> : index + 1}
                </span>
                <span
                  className={cn(
                    'text-xs font-semibold',
                    index === stepIndex ? 'text-white' : 'text-white/40',
                  )}
                >
                  {s.label}
                </span>
                {index < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-turf-line" />}
              </div>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* ------------------------------------------------------ step: date */}
          {step === 'date' && (
            <motion.div
              key="date"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="font-display text-2xl font-extrabold text-white">1. Select your date</h2>
              <p className="mt-1 text-sm text-white/50">Bookings open {settings.booking.max_days_ahead} days ahead.</p>
              <div className="mt-6 grid grid-cols-4 gap-2.5 sm:grid-cols-6 md:grid-cols-7">
                {days.map((day) => {
                  const label = dayLabel(day);
                  const active = day === date;
                  return (
                    <button
                      key={day}
                      onClick={() => {
                        setDate(day);
                        setSlot(null);
                      }}
                      className={cn(
                        'rounded-xl border px-2 py-3 text-center transition',
                        active
                          ? 'border-turf-green bg-turf-green/15 shadow-glow-sm'
                          : 'border-turf-line bg-black/40 hover:border-turf-green/50',
                      )}
                    >
                      <span className={cn('block text-[10px] uppercase tracking-wider', active ? 'text-turf-bright' : 'text-white/40')}>
                        {label.weekday}
                      </span>
                      <span className={cn('block font-display text-xl font-extrabold', active ? 'text-white' : 'text-white/80')}>
                        {label.day}
                      </span>
                      <span className={cn('block text-[10px] uppercase tracking-wider', active ? 'text-turf-bright' : 'text-white/40')}>
                        {label.month}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-8 flex justify-end">
                <button onClick={() => goTo('slot')} className="btn-primary" disabled={loadingSlots}>
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* ------------------------------------------------------ step: slot */}
          {step === 'slot' && (
            <motion.div
              key="slot"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="font-display text-2xl font-extrabold text-white">
                2. Choose your {formatDateLabel(date)} slot
              </h2>
              <p className="mt-1 text-sm text-white/50">
                Every slot is exactly 1 hour. Prices depend on the start time.
              </p>

              {loadingSlots ? (
                <div className="mt-10 flex items-center gap-3 text-sm text-white/50">
                  <Loader2 className="h-4 w-4 animate-spin text-turf-bright" /> Loading live availability…
                </div>
              ) : slotError ? (
                <p className="mt-10 rounded-xl border border-rose-400/40 bg-rose-400/10 p-4 text-sm text-rose-300">
                  {slotError}
                </p>
              ) : (
                <div className="mt-6 space-y-7">
                  {[
                    { title: 'Morning', icon: Sun, list: morningSlots },
                    { title: 'Night', icon: Moon, list: nightSlots },
                  ].map((group) => (
                    <div key={group.title}>
                      <div className="mb-3 flex items-center gap-2">
                        <group.icon className="h-4 w-4 text-turf-bright" />
                        <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-white/70">
                          {group.title}
                        </h3>
                        <span className="text-xs text-white/35">
                          ₹{group.title === 'Morning' ? settings.pricing.morning : settings.pricing.night}/hour
                        </span>
                      </div>
                      {group.list.length === 0 ? (
                        <p className="text-sm text-white/35">No slots in this window.</p>
                      ) : (
                        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                          {group.list.map((s) => {
                            const active = slot?.id === s.id;
                            return (
                              <button
                                key={s.id}
                                disabled={!s.available}
                                onClick={() => setSlot(s)}
                                className={cn(
                                  'rounded-xl border px-2 py-3 text-center transition',
                                  active
                                    ? 'border-turf-green bg-turf-green text-black shadow-glow-sm'
                                    : s.available
                                      ? 'border-turf-line bg-black/40 text-white hover:border-turf-green/60'
                                      : 'cursor-not-allowed border-turf-line/60 bg-black/20 text-white/25 line-through',
                                )}
                              >
                                <span className="block text-sm font-bold">{formatTime12(s.start_time)}</span>
                                <span className={cn('mt-1 block text-[10px] uppercase tracking-wider', active ? 'text-black/70' : 'text-white/35')}>
                                  {s.available ? 'Open' : s.reason}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-8 flex items-center justify-between">
                <button onClick={() => goTo('date')} className="btn-ghost btn-sm">
                  <ArrowLeft className="h-4 w-4" /> Date
                </button>
                <button onClick={() => goTo('details')} className="btn-primary" disabled={!slot}>
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* ---------------------------------------------------- step: details */}
          {step === 'details' && (
            <motion.div
              key="details"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="font-display text-2xl font-extrabold text-white">3. Your details</h2>
              <p className="mt-1 text-sm text-white/50">
                We use these to reserve the slot and send your WhatsApp confirmation.
              </p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Full name</label>
                  <input
                    className="input"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Rahul Sharma"
                  />
                </div>
                <div>
                  <label className="label">Mobile number</label>
                  <input
                    className="input"
                    value={form.mobile}
                    onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                    placeholder="98765 43210"
                    inputMode="tel"
                  />
                  {form.mobile && !mobileValid && (
                    <p className="mt-1.5 text-xs text-rose-300">Enter a valid 10-digit number.</p>
                  )}
                </div>
                <div>
                  <label className="label">Number of players</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={settings.booking.min_players}
                      max={settings.booking.max_players}
                      value={form.players}
                      onChange={(e) => setForm((f) => ({ ...f, players: Number(e.target.value) }))}
                      className="w-full accent-turf-green"
                    />
                    <span className="flex items-center gap-1.5 rounded-lg border border-turf-line px-3 py-2 text-sm font-bold text-turf-bright">
                      <Users className="h-4 w-4" /> {form.players}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="label">Email (optional)</label>
                  <input
                    className="input"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="you@example.com"
                    inputMode="email"
                  />
                </div>
              </div>
              <div className="mt-8 flex items-center justify-between">
                <button onClick={() => goTo('slot')} className="btn-ghost btn-sm">
                  <ArrowLeft className="h-4 w-4" /> Slot
                </button>
                <button onClick={() => goTo('payment')} className="btn-primary" disabled={!detailsValid}>
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* ---------------------------------------------------- step: payment */}
          {step === 'payment' && (
            <motion.div
              key="payment"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="font-display text-2xl font-extrabold text-white">4. Payment method</h2>
              <p className="mt-1 text-sm text-white/50">
                Pay now with UPI / cards, or pay at the ground when you arrive.
              </p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <button
                  onClick={() => setPaymentMethod('online')}
                  disabled={!settings.payment.online_enabled}
                  className={cn(
                    'rounded-2xl border p-5 text-left transition',
                    paymentMethod === 'online'
                      ? 'border-turf-green bg-turf-green/10 shadow-glow-sm'
                      : 'border-turf-line bg-black/40 hover:border-turf-green/50',
                    !settings.payment.online_enabled && 'cursor-not-allowed opacity-40',
                  )}
                >
                  <CreditCard className="h-6 w-6 text-turf-bright" />
                  <h3 className="mt-3 font-display text-lg font-bold text-white">Pay Online</h3>
                  <p className="mt-1 text-xs text-white/50">
                    UPI, debit card, credit card, netbanking. Server-side verification.
                  </p>
                  {!settings.payment.online_enabled && (
                    <p className="mt-2 text-xs text-amber-300">Currently unavailable</p>
                  )}
                </button>
                <button
                  onClick={() => setPaymentMethod('turf')}
                  disabled={!settings.payment.pay_at_turf_enabled}
                  className={cn(
                    'rounded-2xl border p-5 text-left transition',
                    paymentMethod === 'turf'
                      ? 'border-turf-green bg-turf-green/10 shadow-glow-sm'
                      : 'border-turf-line bg-black/40 hover:border-turf-green/50',
                    !settings.payment.pay_at_turf_enabled && 'cursor-not-allowed opacity-40',
                  )}
                >
                  <Wallet className="h-6 w-6 text-turf-bright" />
                  <h3 className="mt-3 font-display text-lg font-bold text-white">Pay at Turf</h3>
                  <p className="mt-1 text-xs text-white/50">
                    Reserve now, pay cash or UPI at the ground before your slot.
                  </p>
                </button>
              </div>
              <div className="mt-8 flex items-center justify-between">
                <button onClick={() => goTo('details')} className="btn-ghost btn-sm">
                  <ArrowLeft className="h-4 w-4" /> Details
                </button>
                <button onClick={goToSummary} className="btn-primary">
                  Review booking <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* --------------------------------------------------- step: summary */}
          {step === 'summary' && slot && (
            <motion.div
              key="summary"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="font-display text-2xl font-extrabold text-white">5. Confirm your booking</h2>
              <p className="mt-1 text-sm text-white/50">
                Your request goes to the owner on WhatsApp for instant approval.
              </p>

              <div className="mt-6 overflow-hidden rounded-2xl border border-turf-line">
                <div className="ticket-edge bg-turf-green/10 px-5 py-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-turf-neon">Booking summary</p>
                </div>
                <dl className="divide-y divide-turf-line/70 bg-black/40">
                  {[
                    ['Date', formatDateLabel(date)],
                    ['Starting time', formatTime12(slot.start_time)],
                    ['Ending time', formatTime12(endTime)],
                    ['Duration', '1 Hour'],
                    [
                      'Session',
                      timeInRange(slot.start_time, settings.timing.morning_start, settings.timing.morning_end)
                        ? 'Morning'
                        : 'Night',
                    ],
                    ['Players', String(form.players)],
                    ['Name', form.name],
                    ['Mobile', `+91 ${normalizeMobile(form.mobile)}`],
                    ['Payment', paymentMethod === 'online' ? 'Pay Online' : 'Pay at Turf'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between px-5 py-3 text-sm">
                      <dt className="text-white/45">{label}</dt>
                      <dd className="font-semibold text-white">{value}</dd>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-turf-green/10 px-5 py-4">
                    <dt className="font-display text-base font-bold text-white">Total amount</dt>
                    <dd className="font-display text-2xl font-extrabold text-turf-bright">{inr(amount)}</dd>
                  </div>
                </dl>
              </div>

              {error && (
                <p className="mt-4 rounded-xl border border-rose-400/40 bg-rose-400/10 p-3.5 text-sm text-rose-300">
                  {error}
                </p>
              )}

              <div className="mt-8 flex items-center justify-between">
                <button onClick={() => goTo('payment')} className="btn-ghost btn-sm" disabled={submitting}>
                  <ArrowLeft className="h-4 w-4" /> Payment
                </button>
                <button onClick={submit} className="btn-primary" disabled={submitting || !detailsValid}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Sending request…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> Confirm booking
                    </>
                  )}
                </button>
              </div>
              <p className="mt-4 text-center text-xs text-white/40">
                By confirming you agree to arrive 5–10 minutes before your slot.
              </p>
            </motion.div>
          )}

          {/* --------------------------------------------------- step: success */}
          {step === 'success' && booking && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35 }}
              className="text-center"
            >
              <span className="inline-flex rounded-full bg-turf-green/15 p-5">
                <CheckCircle2 className="h-10 w-10 text-turf-bright" />
              </span>
              <h2 className="mt-6 font-display text-3xl font-extrabold text-white">
                Booking request sent!
              </h2>
              <p className="mt-2 text-sm text-white/55">
                Save your Booking ID. The owner approves requests on WhatsApp.
              </p>

              <div className="mx-auto mt-7 max-w-md rounded-2xl border border-turf-green/40 bg-turf-green/10 p-6">
                <p className="text-xs uppercase tracking-[0.24em] text-turf-neon">Booking ID</p>
                <p className="mt-1 font-display text-5xl font-extrabold tracking-tight text-white">
                  {booking.id}
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <span className="badge badge-pending">
                    <Clock3 className="h-3 w-3" /> Pending approval
                  </span>
                  <span className={cn('badge', booking.payment_status === 'PAID' ? 'badge-paid' : 'badge-pending')}>
                    {booking.payment_status === 'PAID' ? 'Paid' : 'Payment pending'}
                  </span>
                </div>
              </div>

              <dl className="mx-auto mt-6 grid max-w-md gap-2 text-left text-sm">
                {[
                  [CalendarDays, 'Date', formatDateLabel(booking.booking_date)],
                  [Clock3, 'Time', `${formatTime12(booking.start_time)} – ${formatTime12(booking.end_time)}`],
                  [Sun, 'Session', booking.session === 'MORNING' ? 'Morning' : 'Night'],
                  [Users, 'Players', String(booking.players)],
                  [Wallet, 'Amount', `${inr(booking.amount)} · ${booking.payment_method === 'online' ? 'Pay Online' : 'Pay at Turf'}`],
                ].map(([icon, label, value]) => {
                  const Icon = icon as typeof CalendarDays;
                  return (
                    <div key={label as string} className="flex items-center gap-3 rounded-xl border border-turf-line bg-black/40 px-4 py-3">
                      <Icon className="h-4 w-4 text-turf-bright" />
                      <span className="text-white/45">{label as string}</span>
                      <span className="ml-auto font-semibold text-white">{value as string}</span>
                    </div>
                  );
                })}
              </dl>

              <p className="mx-auto mt-6 flex max-w-md items-start gap-2 rounded-xl border border-turf-line bg-black/40 p-4 text-left text-xs text-white/55">
                <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-turf-bright" />
                Your slot is held for {settings.booking.pending_expiry_minutes} minutes while the
                owner approves. You will get a WhatsApp confirmation with your exact date, start
                and end time.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                {booking.payment_method === 'online' && booking.payment_status !== 'PAID' && (
                  <button
                    onClick={() => {
                      if (paymentSession) setShowPayment(true);
                      else void createOrder();
                    }}
                    className="btn-primary"
                  >
                    <CreditCard className="h-4 w-4" /> Pay online now
                  </button>
                )}
                <a href={`/status?id=${booking.id}&mobile=${booking.customer_mobile}`} className="btn-ghost">
                  Track booking
                </a>
                <button onClick={reset} className="btn-ghost">
                  Book another slot
                </button>
              </div>

              <p className="mt-6 flex items-center justify-center gap-2 text-xs text-white/40">
                <MapPin className="h-3.5 w-3.5" />
                {settings.business.address_line1}, {settings.business.address_line2}
              </p>
              <a
                href={`https://wa.me/91${settings.business.phone_raw}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-turf-bright hover:underline"
              >
                <Phone className="h-3.5 w-3.5" /> Need help? WhatsApp the turf
              </a>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* -------------------------------------------------------- sidebar --- */}
      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <div className="card">
          <h3 className="font-display text-lg font-bold text-white">Your selection</h3>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-white/45">Date</span>
              <span className="font-semibold text-white">{formatDateLabel(date)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/45">Slot</span>
              <span className="font-semibold text-white">
                {slot ? `${formatTime12(slot.start_time)} – ${formatTime12(endTime)}` : 'Not selected'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/45">Duration</span>
              <span className="font-semibold text-white">1 Hour</span>
            </div>
            <div className="flex justify-between border-t border-turf-line pt-3">
              <span className="text-white/45">Amount</span>
              <span className="font-display text-xl font-extrabold text-turf-bright">
                {slot ? inr(amount) : '—'}
              </span>
            </div>
          </div>
          <div className="mt-5 rounded-xl border border-turf-line bg-black/40 p-3.5 text-xs text-white/50">
            <p className="flex items-center gap-2">
              <Sun className="h-3.5 w-3.5 text-turf-bright" /> Morning {inr(settings.pricing.morning)}/hr
            </p>
            <p className="mt-1.5 flex items-center gap-2">
              <Moon className="h-3.5 w-3.5 text-turf-bright" /> Night {inr(settings.pricing.night)}/hr
            </p>
          </div>
        </div>

        <div className="card">
          <h3 className="font-display text-lg font-bold text-white">Ground rules</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-white/60">
            {[
              'Every slot is exactly one hour.',
              'Slots are released automatically if not approved in time.',
              'Carry a valid ID for your first visit.',
              'Please arrive 5–10 minutes early.',
            ].map((rule) => (
              <li key={rule} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-turf-bright" />
                {rule}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {showPayment && booking && paymentSession && (
        <PaymentModal
          booking={booking}
          session={paymentSession}
          onClose={() => setShowPayment(false)}
          onPaid={(updated) => setBooking(updated)}
        />
      )}
    </div>
  );
}
