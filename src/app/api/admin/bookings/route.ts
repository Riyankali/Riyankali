import { z } from 'zod';
import { checkOrigin, error, json, limit, parseJson, requireAdmin } from '@/lib/api';
import { listBookings } from '@/lib/bookings';
import { createBookingWithNotification } from '@/lib/workflow';
import { approveAndNotify } from '@/lib/workflow';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const url = new URL(req.url);
  const result = await listBookings({
    search: url.searchParams.get('search') ?? undefined,
    status: url.searchParams.get('status') ?? undefined,
    date: url.searchParams.get('date') ?? undefined,
    from: url.searchParams.get('from') ?? undefined,
    to: url.searchParams.get('to') ?? undefined,
    page: Number(url.searchParams.get('page') ?? 1),
    limit: Number(url.searchParams.get('limit') ?? 25),
  });
  return json({ ok: true, ...result });
}

const manualSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slotId: z.string().min(4).optional(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  name: z.string().trim().min(2).max(60),
  mobile: z.string().trim().min(10).max(20),
  email: z.string().trim().email().max(120).optional().nullable(),
  players: z.number().int().min(1).max(30),
  paymentMethod: z.enum(['online', 'turf']),
  status: z.enum(['PENDING', 'CONFIRMED']).optional(),
  notes: z.string().trim().max(300).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`admin-booking:${clientIp(req)}`, 30, 60_000);
  if (denied) return denied;

  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = manualSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.issues[0]?.message || 'Invalid booking.');

  const result = await createBookingWithNotification(parsed.data);
  if (!result.ok) return error(result.error, 409);

  let booking = result.booking;
  if (parsed.data.status === 'CONFIRMED' && booking.status === 'PENDING') {
    const approved = await approveAndNotify(booking.id, 'admin', auth.user!.username);
    if (approved.ok) booking = approved.booking ?? booking;
  }

  return json({ ok: true, booking }, 201);
}
