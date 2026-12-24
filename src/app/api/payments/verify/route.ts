import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { verifyCheckout } from '@/lib/payments';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`verify:${clientIp(req)}`, 15, 60_000);
  if (denied) return denied;

  const body = await parseJson<{ orderId?: string; paymentId?: string; signature?: string }>(req);
  if (!body?.orderId || !body?.paymentId || !body?.signature) {
    return error('Missing Razorpay payment details.');
  }
  const result = await verifyCheckout(body.orderId, body.paymentId, body.signature);
  if (!result.ok) return error(result.error || 'Payment verification failed.', 422);
  return json({ ok: true, booking: result.booking });
}
