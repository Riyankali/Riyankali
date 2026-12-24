// ============================================================================
// GULLY TURF GKL - API helpers shared by route handlers
// ============================================================================
import { NextResponse } from 'next/server';
import { getSessionUser, isSafeOrigin } from './auth';
import { rateLimit, startRateLimiterSweeper } from './ratelimit';

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data as Record<string, unknown>, { status });
}

export function error(message: string, status = 400, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

export async function requireAdmin(): Promise<
  { user: Awaited<ReturnType<typeof getSessionUser>> } | { response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) return { response: error('Authentication required.', 401) };
  return { user };
}

/**
 * Whether the current request was served over HTTPS. The session cookie is
 * marked Secure only in that case — otherwise a local http:// preview would
 * silently drop the cookie and login would appear to do nothing.
 */
export function isSecureRequest(req: Request): boolean {
  const proto =
    req.headers.get('x-forwarded-proto') ??
    req.headers.get('x-forwarded-ssl') ??
    (req.url.startsWith('https:') ? 'https' : 'http');
  return String(proto).split(',')[0].trim() === 'https';
}

export function checkOrigin(req: Request): NextResponse | null {
  if (!isSafeOrigin(req)) return error('Invalid request origin.', 403);
  return null;
}

export function limit(key: string, limitCount: number, windowMs: number): NextResponse | null {
  startRateLimiterSweeper();
  const result = rateLimit(key, limitCount, windowMs);
  if (!result.ok) {
    return error(
      `Too many requests. Please retry in ${result.retryAfterSeconds}s.`,
      429,
      { retryAfter: result.retryAfterSeconds },
    );
  }
  return null;
}

export async function parseJson<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    const body = await req.json();
    return (body ?? {}) as T;
  } catch {
    return null;
  }
}
