import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { resetPassword } from '@/lib/auth';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`reset:${clientIp(req)}`, 8, 60 * 60_000);
  if (denied) return denied;
  const body = await parseJson<{ token?: string; password?: string }>(req);
  if (!body?.token || !body?.password) return error('Reset token and new password are required.');
  const result = await resetPassword(body.token, body.password);
  if (!result.ok) return error(result.error || 'Reset failed.', 422);
  return json({ ok: true, message: 'Password updated. Please sign in.' });
}
