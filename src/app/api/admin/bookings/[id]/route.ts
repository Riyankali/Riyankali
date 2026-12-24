import { z } from 'zod';
import { checkOrigin, error, json, parseJson, requireAdmin } from '@/lib/api';
import { getApprovalLogs, getBooking, updateBookingDetails } from '@/lib/bookings';
import { approveAndNotify, cancelAndNotify, rejectAndNotify } from '@/lib/workflow';
import { getPaymentsForBooking, refundPayment } from '@/lib/payments';
import { getMessagesForBooking, resendMessage, sendCustomerConfirmation } from '@/lib/whatsapp';
import { logActivity } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const booking = await getBooking(params.id);
  if (!booking) return error('Booking not found.', 404);
  const [logs, messages, payments] = await Promise.all([
    getApprovalLogs(booking.id),
    getMessagesForBooking(booking.id),
    getPaymentsForBooking(booking.id),
  ]);
  return json({ ok: true, booking, logs, messages, payments });
}

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('approve'),
    notify: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('reject'),
    reason: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal('cancel'),
    reason: z.string().trim().max(300).optional(),
  }),
  z.object({
    action: z.literal('edit'),
    customer_name: z.string().trim().min(2).max(60).optional(),
    customer_mobile: z.string().trim().min(10).max(20).optional(),
    customer_email: z.string().trim().email().max(120).optional().nullable(),
    players: z.number().int().min(1).max(30).optional(),
    amount: z.number().int().min(0).max(100000).optional(),
    notes: z.string().trim().max(300).optional().nullable(),
  }),
  z.object({ action: z.literal('resend_confirmation') }),
  z.object({ action: z.literal('resend_owner_notification') }),
  z.object({ action: z.literal('refund'), paymentId: z.string().min(3) }),
  z.object({ action: z.literal('resend_message'), messageId: z.string().min(3) }),
]);

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;

  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.issues[0]?.message || 'Invalid action.');

  const booking = await getBooking(params.id);
  if (!booking) return error('Booking not found.', 404);

  const adminName = auth.user!.username;
  const data = parsed.data;
  let result: unknown = null;

  switch (data.action) {
    case 'approve': {
      const res = await approveAndNotify(booking.id, 'admin', adminName);
      if (!res.ok) return error(`Cannot approve: ${res.reason}`, 409);
      result =
        res.reason === 'already_confirmed'
          ? { booking: res.booking, duplicate: true }
          : res.booking;
      break;
    }
    case 'reject': {
      const res = await rejectAndNotify(booking.id, 'admin', adminName, data.reason ?? null);
      if (!res.ok) return error(`Cannot reject: ${res.reason}`, 409);
      result =
        res.reason === 'already_rejected'
          ? { booking: res.booking, duplicate: true }
          : res.booking;
      break;
    }
    case 'cancel': {
      const res = await cancelAndNotify(booking.id, 'admin', adminName, data.reason ?? null);
      if (!res.ok) return error(`Cannot cancel: ${res.reason}`, 409);
      result =
        res.reason === 'already_cancelled'
          ? { booking: res.booking, duplicate: true }
          : res.booking;
      break;
    }
    case 'edit': {
      const updated = await updateBookingDetails(booking.id, {
        customer_name: data.customer_name,
        customer_mobile: data.customer_mobile,
        customer_email: data.customer_email,
        players: data.players,
        amount: data.amount,
        notes: data.notes,
      });
      await logActivity(auth.user!.id, 'BOOKING_EDIT', `Edited booking ${booking.id}`, null);
      result = updated;
      break;
    }
    case 'resend_confirmation': {
      const message = await sendCustomerConfirmation(booking, { force: true });
      result = { resent: Boolean(message), messageId: message?.id ?? null };
      break;
    }
    case 'resend_owner_notification': {
      const { sendOwnerNotification } = await import('@/lib/whatsapp');
      const message = await sendOwnerNotification(booking);
      result = { resent: Boolean(message), messageId: message?.id ?? null };
      break;
    }
    case 'resend_message': {
      const message = await resendMessage(data.messageId);
      if (!message) return error('Message not found.', 404);
      result = { resent: true, message };
      break;
    }
    case 'refund': {
      const res = await refundPayment(data.paymentId);
      if (!res.ok) return error(res.error || 'Refund failed.', 422);
      result = { refunded: true };
      break;
    }
    default:
      return error('Unknown action.', 422);
  }

  await logActivity(auth.user!.id, `BOOKING_${data.action.toUpperCase()}`, booking.id, null);
  return json({ ok: true, result: result ?? undefined });
}
