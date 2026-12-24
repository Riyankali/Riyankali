import { z } from 'zod';
import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { createBookingWithNotification } from '@/lib/workflow';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const schema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
    slotId: z.string().min(4).optional(),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid time')
      .optional(),
    name: z.string().trim().min(2, 'Name is too short').max(60, 'Name is too long'),
    mobile: z.string().trim().min(10).max(20),
    email: z.string().trim().email('Invalid email').max(120).optional().nullable(),
    players: z.number().int().min(1).max(30),
    paymentMethod: z.enum(['online', 'turf']),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.slotId || v.startTime, { message: 'Please select a time slot.' });

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;

  const ip = clientIp(req);
  const denied = limit(`booking-create:${ip}`, 8, 60_000);
  if (denied) return denied;

  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message || 'Invalid booking details.', 422, {
      issues: parsed.error.issues,
    });
  }

  const result = await createBookingWithNotification(parsed.data);
  if (!result.ok) {
    return error(result.error, result.code === 'slot_unavailable' ? 409 : 422, {
      code: result.code,
    });
  }

  return json(
    {
      ok: true,
      booking: result.booking,
      payment: {
        method: result.booking.payment_method,
        status: result.booking.payment_status,
        amount: result.booking.amount,
      },
      next_step:
        result.booking.payment_method === 'online'
          ? 'create_payment_order'
          : 'await_owner_approval',
    },
    201,
  );
}
