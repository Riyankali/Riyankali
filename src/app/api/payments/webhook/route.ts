import { error, json } from '@/lib/api';
import { handleWebhook } from '@/lib/payments';
import { logActivity } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const signature = req.headers.get('x-razorpay-signature');
  const raw = await req.text();
  const result = await handleWebhook(raw, signature);
  if (!result.ok) {
    await logActivity(null, 'PAYMENT_WEBHOOK_REJECTED', result.error ?? 'rejected', 'razorpay');
    return error(result.error || 'Webhook rejected.', 400);
  }
  return json({ ok: true, event: result.event });
}
