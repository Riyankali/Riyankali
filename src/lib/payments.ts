// ============================================================================
// GULLY TURF GKL - Razorpay payment integration (server-side verification only)
// When Razorpay keys are absent the app runs in a clearly labelled TEST mode
// where orders are created and confirmed entirely server-side.
// ============================================================================
import { createHmac, timingSafeEqual } from 'crypto';
import { getDb } from './db';
import { config } from './config';
import { getBooking, setPaymentStatus } from './bookings';
import type { Booking, Payment } from './types';
import { nowIso, uid } from './utils';

export interface OrderResult {
  ok: boolean;
  error?: string;
  mode: 'live' | 'test';
  orderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string | null;
  token?: string;
  booking?: Booking;
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function razorpaySignature(orderId: string, paymentId: string): string {
  return createHmac('sha256', config.razorpay.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export function simulateToken(orderId: string, bookingId: string): string {
  return createHmac('sha256', config.sessionSecret).update(`${orderId}|${bookingId}`).digest('hex');
}

export async function createOrderForBooking(bookingId: string): Promise<OrderResult> {
  const booking = await getBooking(bookingId);
  if (!booking) return { ok: false, error: 'Booking not found.', mode: config.razorpay.configured ? 'live' : 'test' };
  if (booking.payment_status === 'PAID') {
    return { ok: true, mode: config.razorpay.configured ? 'live' : 'test', booking, orderId: 'already-paid' };
  }

  const db = await getDb();
  if (config.razorpay.configured) {
    try {
      const auth = Buffer.from(
        `${config.razorpay.keyId}:${config.razorpay.keySecret}`,
      ).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: booking.amount * 100,
          currency: 'INR',
          receipt: booking.id.slice(0, 40),
          notes: {
            booking_id: booking.id,
            customer_name: booking.customer_name,
            booking_date: booking.booking_date,
            start_time: booking.start_time,
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        error?: { description?: string };
      };
      if (!res.ok || !data.id) {
        return {
          ok: false,
          mode: 'live',
          error: data.error?.description || `Razorpay order failed (${res.status})`,
        };
      }
      await db.run(
        `INSERT INTO payments (id, booking_id, provider, order_id, amount, currency, status, created_at)
         VALUES (?, ?, 'razorpay', ?, ?, 'INR', 'PENDING', ?)`,
        [uid('pay_'), booking.id, data.id, booking.amount, nowIso()],
      );
      return {
        ok: true,
        mode: 'live',
        orderId: data.id,
        amount: booking.amount * 100,
        currency: 'INR',
        keyId: config.razorpay.keyId,
        booking,
      };
    } catch (err) {
      return {
        ok: false,
        mode: 'live',
        error: err instanceof Error ? err.message : 'Razorpay unreachable',
      };
    }
  }

  // TEST MODE - simulated order, verified server-side later.
  const orderId = 'ord_sim_' + uid('').slice(0, 18);
  await db.run(
    `INSERT INTO payments (id, booking_id, provider, order_id, amount, currency, status, created_at)
     VALUES (?, ?, 'simulated', ?, ?, 'INR', 'PENDING', ?)`,
    [uid('pay_'), booking.id, orderId, booking.amount, nowIso()],
  );
  return {
    ok: true,
    mode: 'test',
    orderId,
    amount: booking.amount * 100,
    currency: 'INR',
    keyId: null,
    token: simulateToken(orderId, booking.id),
    booking,
  };
}

async function markOrderPaid(
  orderId: string,
  paymentId: string,
  signature: string | null,
  method: string | null,
  raw: unknown,
): Promise<{ ok: boolean; error?: string; booking?: Booking }> {
  const db = await getDb();
  const payment = await db.get<Payment>('SELECT * FROM payments WHERE order_id = ?', [orderId]);
  if (!payment) return { ok: false, error: 'Unknown payment order.' };
  if (payment.status === 'PAID') {
    const booking = await getBooking(payment.booking_id);
    return { ok: true, booking: booking ?? undefined };
  }
  const now = nowIso();
  await db.run(
    `UPDATE payments
        SET status = 'PAID', payment_id = ?, signature = ?, method = ?, paid_at = ?, raw = ?
      WHERE id = ? AND status <> 'PAID'`,
    [paymentId, signature, method, now, JSON.stringify(raw ?? {}), payment.id],
  );
  await setPaymentStatus(payment.booking_id, 'PAID');
  await db.run(
    `INSERT INTO approval_logs (id, booking_id, action, actor, actor_detail, notes, created_at)
     VALUES (?, ?, 'PAYMENT', 'razorpay', ?, 'Payment captured', ?)`,
    [uid('log_'), payment.booking_id, paymentId, now],
  );
  const booking = await getBooking(payment.booking_id);
  return { ok: true, booking: booking ?? undefined };
}

/** Server-side verification of the Razorpay checkout response. */
export async function verifyCheckout(
  orderId: string,
  paymentId: string,
  signature: string,
): Promise<{ ok: boolean; error?: string; booking?: Booking }> {
  if (!config.razorpay.configured) {
    return { ok: false, error: 'Razorpay is not configured.' };
  }
  const expected = razorpaySignature(orderId, paymentId);
  if (!safeEqual(expected, signature)) {
    return { ok: false, error: 'Payment signature verification failed.' };
  }
  return markOrderPaid(orderId, paymentId, signature, 'checkout', null);
}

/** Server-side confirmation of a TEST-mode order. */
export async function confirmSimulatedOrder(
  orderId: string,
  token: string,
): Promise<{ ok: boolean; error?: string; booking?: Booking }> {
  const db = await getDb();
  const payment = await db.get<Payment>('SELECT * FROM payments WHERE order_id = ?', [orderId]);
  if (!payment) return { ok: false, error: 'Unknown payment order.' };
  const expected = simulateToken(orderId, payment.booking_id);
  if (!safeEqual(expected, token)) return { ok: false, error: 'Invalid payment token.' };
  if (payment.status === 'PAID') {
    return { ok: true, booking: (await getBooking(payment.booking_id)) ?? undefined };
  }
  return markOrderPaid(orderId, 'sim_' + uid('').slice(0, 16), null, 'simulated-upi', {
    simulated: true,
  });
}

/** Razorpay webhook: signature verified with the webhook secret. */
export async function handleWebhook(
  rawBody: string,
  signatureHeader: string | null,
): Promise<{ ok: boolean; error?: string; event?: string }> {
  if (!config.razorpay.configured) return { ok: false, error: 'Razorpay not configured.' };
  if (!config.razorpay.webhookSecret) return { ok: false, error: 'Webhook secret not configured.' };
  const expected = createHmac('sha256', config.razorpay.webhookSecret).update(rawBody).digest('hex');
  if (!signatureHeader || !safeEqual(expected, signatureHeader)) {
    return { ok: false, error: 'Webhook signature mismatch.' };
  }
  let payload: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; method?: string } };
      order?: { entity?: { id?: string } };
      refund?: { entity?: { payment_id?: string } };
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { ok: false, error: 'Invalid JSON payload.' };
  }
  const event = payload.event ?? '';
  const entity = payload.payload?.payment?.entity;
  const orderId = entity?.order_id ?? payload.payload?.order?.entity?.id ?? '';
  const paymentId = entity?.id ?? '';

  if (event === 'payment.captured' && orderId) {
    const result = await markOrderPaid(orderId, paymentId, null, entity?.method ?? null, payload);
    return { ok: result.ok, error: result.error, event };
  }
  if (event === 'payment.failed' && orderId) {
    const db = await getDb();
    await db.run(`UPDATE payments SET status = 'FAILED', raw = ? WHERE order_id = ?`, [
      JSON.stringify(payload),
      orderId,
    ]);
    return { ok: true, event };
  }
  if (event === 'refund.processed') {
    const db = await getDb();
    const refund = payload.payload?.refund?.entity;
    await db.run(
      `UPDATE payments SET status = 'REFUNDED', raw = ? WHERE payment_id = ?`,
      [JSON.stringify(payload), refund?.payment_id ?? ''],
    );
    const payment = await db.get<Payment>('SELECT * FROM payments WHERE payment_id = ?', [
      refund?.payment_id ?? '',
    ]);
    if (payment) await setPaymentStatus(payment.booking_id, 'REFUNDED');
    return { ok: true, event };
  }
  return { ok: true, event };
}

export async function refundPayment(paymentId: string): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const payment = await db.get<Payment>('SELECT * FROM payments WHERE id = ? OR payment_id = ?', [
    paymentId,
    paymentId,
  ]);
  if (!payment) return { ok: false, error: 'Payment not found.' };

  if (config.razorpay.configured && payment.provider === 'razorpay' && payment.payment_id) {
    try {
      const auth = Buffer.from(
        `${config.razorpay.keyId}:${config.razorpay.keySecret}`,
      ).toString('base64');
      const res = await fetch(
        `https://api.razorpay.com/v1/payments/${payment.payment_id}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ speed: 'normal' }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: { description?: string } };
        return { ok: false, error: data.error?.description || `Refund failed (${res.status})` };
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Refund failed' };
    }
  }
  await db.run(`UPDATE payments SET status = 'REFUNDED' WHERE id = ?`, [payment.id]);
  await setPaymentStatus(payment.booking_id, 'REFUNDED');
  return { ok: true };
}

export async function listPayments(bookingId?: string): Promise<Payment[]> {
  const db = await getDb();
  if (bookingId) {
    return db.all<Payment>('SELECT * FROM payments WHERE booking_id = ? ORDER BY created_at DESC', [
      bookingId,
    ]);
  }
  return db.all<Payment>('SELECT * FROM payments ORDER BY created_at DESC LIMIT 200');
}

export async function getPaymentsForBooking(bookingId: string): Promise<Payment[]> {
  return listPayments(bookingId);
}
