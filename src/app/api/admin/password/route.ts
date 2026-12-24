import { z } from 'zod';
import { checkOrigin, error, json, parseJson, requireAdmin } from '@/lib/api';
import { changePassword } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(100),
});

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;
  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) return error(parsed.error.issues[0]?.message || 'Invalid request.');
  const result = await changePassword(
    auth.user!.id,
    parsed.data.currentPassword,
    parsed.data.newPassword,
  );
  if (!result.ok) return error(result.error || 'Password change failed.', 422);
  return json({ ok: true, message: 'Password updated. Please sign in again.' });
}
