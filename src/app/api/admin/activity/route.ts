import { json, requireAdmin } from '@/lib/api';
import { listActivity } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const activity = await listActivity(150);
  return json({ ok: true, activity });
}
