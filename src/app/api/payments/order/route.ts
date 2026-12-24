import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { createOrderForBooking } from '@/lib/payments';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`order:${clientIp(req)}`, 15, 60_000);
  if (denied) return denied;

  const body = await parseJson<{ bookingId?: string }>(req);
  if (!body?.bookingId) return error('bookingId is required.');
  const result = await createOrderForBooking(body.bookingId);
  if (!result.ok) return error(result.error || 'Could not create payment order.', 400);
  return json(result);
}
