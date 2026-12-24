import { z } from 'zod';
import { checkOrigin, error, json, parseJson, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { refundPayment } from '@/lib/payments';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const db = await getDb();
  const rows = await db.all(
    `SELECT p.*, b.customer_name, b.booking_date, b.start_time
       FROM payments p
       LEFT JOIN bookings b ON b.id = p.booking_id
      ORDER BY p.created_at DESC LIMIT 200`,
  );
  return json({ ok: true, payments: rows });
}

const schema = z.object({ action: z.literal('refund'), paymentId: z.string().min(3) });

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;
  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) return error('Invalid refund request.');
  const result = await refundPayment(parsed.data.paymentId);
  if (!result.ok) return error(result.error || 'Refund failed.', 422);
  return json({ ok: true });
}
