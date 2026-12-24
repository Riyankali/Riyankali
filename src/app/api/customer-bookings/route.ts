import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { getCustomerBookings } from '@/lib/bookings';
import { clientIp, formatDateLabel, formatTime12, inr, normalizeMobile } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/** Customer booking history, looked up by mobile number only. */
export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`history:${clientIp(req)}`, 12, 60_000);
  if (denied) return denied;
  const body = await parseJson<{ mobile?: string }>(req);
  const mobile = normalizeMobile(body?.mobile ?? '');
  if (!mobile) return error('Enter a valid 10-digit mobile number.');
  const bookings = await getCustomerBookings(mobile);
  return json({
    ok: true,
    mobile: `+91 ${mobile}`,
    count: bookings.length,
    bookings: bookings.map((b) => ({
      id: b.id,
      status: b.status,
      date: b.booking_date,
      date_label: formatDateLabel(b.booking_date),
      start_time: formatTime12(b.start_time),
      end_time: formatTime12(b.end_time),
      amount: b.amount,
      amount_label: inr(b.amount),
      payment_method: b.payment_method,
      payment_status: b.payment_status,
      players: b.players,
    })),
  });
}
