import { json, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const search = new URL(req.url).searchParams.get('search') ?? '';
  const db = await getDb();
  const params: unknown[] = [];
  let clause = '';
  if (search) {
    clause = 'WHERE c.name LIKE ? OR c.mobile LIKE ?';
    params.push(`%${search}%`, `%${search}%`);
  }
  const rows = await db.all(
    `SELECT c.id, c.name, c.mobile, c.email, c.created_at,
            COUNT(b.id) AS bookings,
            SUM(CASE WHEN b.status = 'CONFIRMED' THEN b.amount ELSE 0 END) AS spent,
            MAX(b.created_at) AS last_booking_at
       FROM customers c
       LEFT JOIN bookings b ON b.customer_id = c.id
       ${clause}
      GROUP BY c.id
      ORDER BY c.created_at DESC
      LIMIT 300`,
    params,
  );
  return json({ ok: true, customers: rows });
}
