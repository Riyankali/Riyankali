import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { confirmSimulatedOrder } from '@/lib/payments';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`simpay:${clientIp(req)}`, 20, 60_000);
  if (denied) return denied;

  const body = await parseJson<{ orderId?: string; token?: string }>(req);
  if (!body?.orderId || !body?.token) return error('Invalid payment session.');
  const result = await confirmSimulatedOrder(body.orderId, body.token);
  if ('ok' in result && result.ok === false) {
    return error((result as { error: string }).error, 422);
  }
  return json({ ok: true, booking: result.booking });
}
