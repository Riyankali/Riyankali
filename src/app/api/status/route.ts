import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { findBookingForCustomer, getApprovalLogs } from '@/lib/bookings';
import { getPaymentsForBooking } from '@/lib/payments';
import { formatDateLabel, formatTime12, inr } from '@/lib/utils';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`status:${clientIp(req)}`, 12, 60_000);
  if (denied) return denied;

  const body = await parseJson<{ id?: string; mobile?: string }>(req);
  if (!body?.id || !body?.mobile) return error('Booking ID and mobile number are required.');

  const booking = await findBookingForCustomer(body.id, body.mobile);
  if (!booking) {
    return error('No booking found for that Booking ID and mobile number.', 404);
  }

  const logs = await getApprovalLogs(booking.id);
  const payments = await getPaymentsForBooking(booking.id);

  return json({
    ok: true,
    booking: {
      id: booking.id,
      status: booking.status,
      customer_name: booking.customer_name,
      customer_mobile: booking.customer_mobile,
      booking_date: booking.booking_date,
      booking_date_label: formatDateLabel(booking.booking_date),
      start_time: booking.start_time,
      start_time_label: formatTime12(booking.start_time),
      end_time: booking.end_time,
      end_time_label: formatTime12(booking.end_time),
      duration_minutes: booking.duration_minutes,
      players: booking.players,
      amount: booking.amount,
      amount_label: inr(booking.amount),
      payment_method: booking.payment_method,
      payment_method_label: booking.payment_method === 'online' ? 'Pay Online' : 'Pay at Turf',
      payment_status: booking.payment_status,
      owner_approval_time: booking.owner_approval_time,
      rejection_reason: booking.rejection_reason,
      created_at: booking.created_at,
      notes: booking.notes,
    },
    payments: payments.map((p) => ({
      id: p.id,
      status: p.status,
      amount: p.amount,
      method: p.method,
      created_at: p.created_at,
      paid_at: p.paid_at,
    })),
    history: logs.map((l) => ({
      action: l.action,
      actor: l.actor,
      notes: l.notes,
      at: l.created_at,
    })),
  });
}
