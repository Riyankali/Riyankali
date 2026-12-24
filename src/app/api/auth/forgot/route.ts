import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { requestPasswordReset } from '@/lib/auth';
import { clientIp } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`forgot:${clientIp(req)}`, 5, 60 * 60_000);
  if (denied) return denied;
  const body = await parseJson<{ identifier?: string }>(req);
  if (!body?.identifier) return error('Enter your username or email.');
  const result = await requestPasswordReset(body.identifier);
  return json({
    ok: true,
    message: result.ok
      ? 'If an admin account exists, a reset link has been sent.'
      : result.error,
    // Only returned in local/dev mode where no email provider is configured.
    devLink: result.devToken,
  });
}
