import { error, json, limit } from '@/lib/api';
import { getSlotsForDate } from '@/lib/slots';
import { sweepExpiredWithNotification } from '@/lib/workflow';
import { isValidYmd, todayYmd, addDaysYmd } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const date = url.searchParams.get('date') || todayYmd();
  if (!isValidYmd(date)) return error('Invalid date.');
  const denied = limit(`slots:${url.searchParams.get('date')}`, 60, 60_000);
  if (denied) return denied;

  await sweepExpiredWithNotification();
  const maxDate = addDaysYmd(todayYmd(), 60);
  if (date > maxDate) return error('Date is too far in the future.');

  const slots = await getSlotsForDate(date);
  return json({ ok: true, date, slots });
}
