import { z } from 'zod';
import { checkOrigin, error, json, limit, parseJson, requireAdmin } from '@/lib/api';
import { config } from '@/lib/config';
import { getDb } from '@/lib/db';
import { listMessages, handleOwnerMessage, sendMessage } from '@/lib/whatsapp';
import { getSettings, setOwnerWhatsApp, setSettingRow } from '@/lib/settings';
import { generateVerificationCode, logActivity } from '@/lib/auth';
import { sweepExpiredWithNotification } from '@/lib/workflow';
import { clientIp, digitsOnly, normalizeWhatsappNumber, safeJson } from '@/lib/utils';
import { E } from '@/lib/emoji';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const url = new URL(req.url);
  const messages = await listMessages({
    search: url.searchParams.get('search') ?? undefined,
    status: url.searchParams.get('status') ?? undefined,
    type: url.searchParams.get('type') ?? undefined,
    direction: url.searchParams.get('direction') ?? undefined,
    limit: Number(url.searchParams.get('limit') ?? 100),
  });
  const pending = await getDb().then((db) =>
    db.get<{ value: string } | undefined>('SELECT value FROM turf_settings WHERE key = ?', [
      'owner_change',
    ]),
  );
  return json({
    ok: true,
    messages,
    owner_change_pending: pending?.value ? safeJson(pending.value, null) : null,
    mode: config.whatsapp.mode,
  });
}

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('send'),
    to: z.string().min(6),
    body: z.string().min(1).max(2000),
    bookingId: z.string().optional(),
  }),
  z.object({ action: z.literal('resend'), messageId: z.string().min(3) }),
  z.object({ action: z.literal('simulate'), from: z.string().min(6), text: z.string().min(1).max(1000) }),
  z.object({ action: z.literal('owner_number_request'), number: z.string().min(6) }),
  z.object({ action: z.literal('owner_number_verify'), code: z.string().min(4).max(8) }),
  z.object({ action: z.literal('sweep') }),
]);

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`admin-wa:${clientIp(req)}`, 30, 60_000);
  if (denied) return denied;

  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) return error(parsed.error.issues[0]?.message || 'Invalid action.');
  const data = parsed.data;

  switch (data.action) {
    case 'send': {
      const message = await sendMessage({
        bookingId: data.bookingId ?? null,
        to: normalizeWhatsappNumber(data.to),
        type: 'custom',
        body: data.body,
      });
      await logActivity(auth.user!.id, 'WHATSAPP_SEND', `Custom message to ${data.to}`, null);
      return json({ ok: true, message });
    }
    case 'resend': {
      const { resendMessage } = await import('@/lib/whatsapp');
      const message = await resendMessage(data.messageId);
      if (!message) return error('Message not found.', 404);
      await logActivity(auth.user!.id, 'WHATSAPP_RESEND', message.id, null);
      return json({ ok: true, message });
    }
    case 'simulate': {
      const result = await handleOwnerMessage(data.from, data.text);
      await logActivity(auth.user!.id, 'WHATSAPP_SIMULATE', `${data.from}: ${data.text}`, null);
      return json(result);
    }
    case 'owner_number_request': {
      // Store exactly what the owner typed (digits only); every comparison and
      // the actual send normalise to E.164 internally.
      const number = digitsOnly(data.number);
      if (!/^\d{10,15}$/.test(number)) return error('Enter a valid phone number (10-15 digits).');
      const code = generateVerificationCode();
      await setSettingRow(
        'owner_change',
        { number, code, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() },
        auth.user!.username,
      );
      const message = [
        `${E.cricket} GULLY TURF GKL - OWNER NUMBER CHANGE`,
        '',
        `Verification code: ${code}`,
        '',
        'Enter this code in the admin dashboard to make this number the authorised owner number for booking approvals.',
        '',
        'If you did not request this, ignore this message.',
      ].join('\n');
      await sendMessage({ to: normalizeWhatsappNumber(number), type: 'owner_verification', body: message });
      await logActivity(auth.user!.id, 'OWNER_NUMBER_REQUEST', `Requested change to ${number}`, null);
      return json({
        ok: true,
        mode: config.whatsapp.mode,
        devCode: config.whatsapp.mode === 'local' ? code : undefined,
        message: `Verification code sent to +${number}.`,
      });
    }
    case 'owner_number_verify': {
      const row = await getDb().then((db) =>
        db.get<{ value: string }>('SELECT value FROM turf_settings WHERE key = ?', ['owner_change']),
      );
      const pending = row?.value
        ? safeJson<{ number: string; code: string; expires_at: string } | null>(row.value, null)
        : null;
      if (!pending || pending.code !== data.code) return error('Invalid verification code.', 422);
      if (new Date(pending.expires_at).getTime() < Date.now()) {
        return error('Verification code has expired. Request a new one.', 422);
      }
      await setOwnerWhatsApp(pending.number, auth.user!.username);
      await setSettingRow('owner_change', null, auth.user!.username);
      const settings = await getSettings(true);
      await logActivity(auth.user!.id, 'OWNER_NUMBER_CHANGED', pending.number, null);
      return json({ ok: true, owner_number: settings.owner.whatsapp_number });
    }
    case 'sweep': {
      const expired = await sweepExpiredWithNotification();
      return json({ ok: true, expired: expired.length, bookings: expired.map((b) => b.id) });
    }
    default:
      return error('Unknown action.', 422);
  }
}
