'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, ShieldCheck, Smartphone, X } from 'lucide-react';
import type { Booking } from '@/lib/types';
import { inr } from '@/lib/utils';

export interface PaymentSession {
  orderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string | null;
  token?: string;
  mode?: 'live' | 'test';
}

declare global {
  interface Window {
    Razorpay: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function PaymentModal({
  booking,
  session,
  onClose,
  onPaid,
}: {
  booking: Booking;
  session: PaymentSession;
  onClose: () => void;
  onPaid: (booking: Booking) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const amountLabel = inr(booking.amount);

  async function confirmSimulated(method: string) {
    setStatus('processing');
    setError(null);
    try {
      const res = await fetch('/api/payments/simulate/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: session.orderId, token: session.token }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setStatus('success');
        onPaid(data.booking ?? booking);
      } else {
        setStatus('error');
        setError(data.error || 'Payment could not be confirmed.');
      }
    } catch {
      setStatus('error');
      setError('Network error. Please try again.');
    }
  }

  useEffect(() => {
    if (session.mode !== 'live' || !session.orderId || !session.keyId) return;
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      const options = {
        key: session.keyId,
        amount: session.amount,
        currency: session.currency || 'INR',
        name: 'GULLY TURF GKL',
        description: `Cricket slot ${booking.id} · ${booking.start_time}`,
        order_id: session.orderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setStatus('processing');
          try {
            const res = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              }),
            });
            const data = await res.json();
            if (res.ok && data.ok) {
              setStatus('success');
              onPaid(data.booking ?? booking);
            } else {
              setStatus('error');
              setError(data.error || 'Payment verification failed.');
            }
          } catch {
            setStatus('error');
            setError('Could not verify the payment. Contact support.');
          }
        },
        modal: { ondismiss: () => setStatus((s) => (s === 'processing' ? s : 'idle')) },
        theme: { color: '#22c55e' },
      };
      new window.Razorpay(options).open();
    };
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.orderId, session.mode]);

  const upiApps = useMemo(
    () => [
      { name: 'Google Pay', color: 'from-blue-500 to-indigo-500' },
      { name: 'PhonePe', color: 'from-purple-500 to-fuchsia-500' },
      { name: 'Paytm', color: 'from-sky-500 to-cyan-400' },
      { name: 'BHIM UPI', color: 'from-emerald-500 to-lime-400' },
    ],
    [],
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="glass w-full max-w-md overflow-hidden p-7">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-display text-2xl font-extrabold text-white">Payment</h3>
            <p className="mt-1 text-sm text-white/55">
              Booking {booking.id} · {amountLabel}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full border border-turf-line p-2 text-white/60 hover:text-white"
            aria-label="Close payment"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {session.mode === 'live' ? (
          <div className="mt-6">
            <div className="flex items-center gap-3 rounded-xl border border-turf-line bg-black/40 p-4">
              <CreditCard className="h-5 w-5 text-turf-bright" />
              <p className="text-sm text-white/70">
                The secure Razorpay checkout window has been opened. Complete the payment there.
              </p>
            </div>
            {status === 'processing' && (
              <p className="mt-4 flex items-center gap-2 text-sm text-turf-bright">
                <Loader2 className="h-4 w-4 animate-spin" /> Verifying payment…
              </p>
            )}
            {status === 'error' && (
              <p className="mt-4 rounded-lg border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-300">
                {error}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-6">
            <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
              Test mode — no real money is charged. Razorpay keys are not configured on this
              deployment.
            </div>
            <p className="label mt-6">Choose a payment method</p>
            <div className="grid gap-3">
              {upiApps.map((app) => (
                <button
                  key={app.name}
                  onClick={() => confirmSimulated(app.name)}
                  disabled={status === 'processing'}
                  className="flex items-center gap-3 rounded-xl border border-turf-line bg-black/40 px-4 py-3.5 text-left text-sm font-semibold text-white transition hover:border-turf-green/60 hover:bg-turf-green/10 disabled:opacity-50"
                >
                  <span className={`rounded-lg bg-gradient-to-r ${app.color} p-2`}>
                    <Smartphone className="h-4 w-4 text-white" />
                  </span>
                  {app.name}
                  <span className="ml-auto text-xs text-white/40">UPI</span>
                </button>
              ))}
              <button
                onClick={() => confirmSimulated('card')}
                disabled={status === 'processing'}
                className="flex items-center gap-3 rounded-xl border border-turf-line bg-black/40 px-4 py-3.5 text-left text-sm font-semibold text-white transition hover:border-turf-green/60 hover:bg-turf-green/10 disabled:opacity-50"
              >
                <span className="rounded-lg bg-gradient-to-r from-slate-600 to-slate-400 p-2">
                  <CreditCard className="h-4 w-4 text-white" />
                </span>
                Debit / Credit card
              </button>
            </div>
            {status === 'processing' && (
              <p className="mt-4 flex items-center gap-2 text-sm text-turf-bright">
                <Loader2 className="h-4 w-4 animate-spin" /> Confirming payment…
              </p>
            )}
            {status === 'error' && (
              <p className="mt-4 rounded-lg border border-rose-400/40 bg-rose-400/10 p-3 text-sm text-rose-300">
                {error}
              </p>
            )}
          </div>
        )}

        {status === 'success' && (
          <div className="mt-6 rounded-xl border border-turf-green/50 bg-turf-green/10 p-4 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-turf-bright" />
            <p className="mt-2 font-display text-lg font-bold text-white">Payment successful</p>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-white/60">
              <ShieldCheck className="h-3.5 w-3.5 text-turf-bright" /> Verified server-side
            </p>
            <button onClick={onClose} className="btn-primary mt-4 w-full">
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
