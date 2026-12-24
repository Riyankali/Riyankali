import { json, requireAdmin } from '@/lib/api';
import { getStats, listBookings } from '@/lib/bookings';
import { getSlotsForDate } from '@/lib/slots';
import { listMessages } from '@/lib/whatsapp';
import { getDb } from '@/lib/db';
import { config } from '@/lib/config';
import { getOwnerNumber } from '@/lib/settings';
import { todayYmd } from '@/lib/utils';
import { sweepExpiredWithNotification } from '@/lib/workflow';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;

  await sweepExpiredWithNotification();
  const [stats, recent, slots, messages, logs] = await Promise.all([
    getStats(true),
    listBookings({ limit: 6 }),
    getSlotsForDate(todayYmd()),
    listMessages({ limit: 10 }),
    getDb().then((db) =>
      db.all('SELECT * FROM approval_logs ORDER BY created_at DESC LIMIT 8'),
    ),
  ]);

  return json({
    ok: true,
    stats,
    recent_bookings: recent.bookings,
    todays_slots: slots,
    whatsapp_recent: messages,
    approval_recent: logs,
    integrations: {
      database: config.db.driver,
      whatsapp: config.whatsapp.mode,
      whatsapp_configured: config.whatsapp.configured,
      payments: config.razorpay.configured ? 'live' : 'test',
      email_configured: config.email.configured,
      owner_number: await getOwnerNumber(),
    },
  });
}
