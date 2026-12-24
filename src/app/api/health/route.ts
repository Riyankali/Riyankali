import { json } from '@/lib/api';
import { config } from '@/lib/config';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getDb();
    await db.get('SELECT 1');
    return json({
      ok: true,
      status: 'healthy',
      database: db.dialect,
      whatsapp: config.whatsapp.mode,
      payments: config.razorpay.configured ? 'live' : 'test',
      time: new Date().toISOString(),
    });
  } catch (err) {
    return json(
      { ok: false, status: 'error', error: err instanceof Error ? err.message : 'unknown' },
      500,
    );
  }
}
