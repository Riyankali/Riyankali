import { cookies } from 'next/headers';
import { checkOrigin, error, isSecureRequest, json, limit, parseJson } from '@/lib/api';
import { config } from '@/lib/config';
import { login, requestMeta } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const { ip, userAgent } = requestMeta(req);
  const denied = limit(`login:${ip}`, 8, 5 * 60_000);
  if (denied) return denied;

  const body = await parseJson<{ identifier?: string; password?: string }>(req);
  if (!body?.identifier || !body?.password) {
    return error('Username and password are required.');
  }
  const result = await login(body.identifier, body.password, ip, userAgent);
  if (!result.ok || !result.token) {
    return error(result.error || 'Login failed.', 401);
  }
  cookies().set(config.sessionCookieName, result.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
    maxAge: config.sessionTtlHours * 60 * 60,
  });
  return json({
    ok: true,
    user: {
      id: result.user!.id,
      username: result.user!.username,
      name: result.user!.name,
      role: result.user!.role,
    },
  });
}
