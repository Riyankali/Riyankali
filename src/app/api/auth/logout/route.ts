import { checkOrigin, json } from '@/lib/api';
import { destroySession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  await destroySession();
  return json({ ok: true });
}
