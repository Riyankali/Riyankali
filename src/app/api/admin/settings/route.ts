import { z } from 'zod';
import { checkOrigin, error, json, parseJson, requireAdmin } from '@/lib/api';
import { config } from '@/lib/config';
import { getSettings, updateSetting } from '@/lib/settings';
import { regenerateFutureSlots } from '@/lib/slots';
import { logActivity } from '@/lib/auth';
import type { SettingKey } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const ALLOWED: SettingKey[] = [
  'pricing',
  'timing',
  'booking',
  'payment',
  'notifications',
  'business',
  'owner',
];

const schema = z.object({
  key: z.enum(['pricing', 'timing', 'booking', 'payment', 'notifications', 'business', 'owner']),
  value: z.record(z.string(), z.unknown()),
});

export async function GET() {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const settings = await getSettings(true);
  return json({
    ok: true,
    settings,
    integrations: {
      database: config.db.driver,
      whatsapp_mode: config.whatsapp.mode,
      whatsapp_configured: config.whatsapp.configured,
      whatsapp_phone_number_id: config.whatsapp.phoneNumberId ? 'configured' : 'missing',
      whatsapp_access_token: config.whatsapp.accessToken ? 'configured' : 'missing',
      whatsapp_app_secret: config.whatsapp.appSecret ? 'configured' : 'missing',
      razorpay_configured: config.razorpay.configured,
      razorpay_key_id: config.razorpay.keyId ? 'configured' : 'missing',
      email_configured: config.email.configured,
    },
    env: {
      WHATSAPP_PROVIDER: config.whatsapp.provider,
      WHATSAPP_VERIFY_TOKEN: config.whatsapp.verifyToken,
      RAZORPAY_MODE: config.razorpay.mode,
      ADMIN_BOOTSTRAP_USERNAME: config.bootstrapAdmin.username,
    },
  });
}

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;
  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) return error('Invalid settings payload.');
  if (!ALLOWED.includes(parsed.data.key)) return error('This setting cannot be changed.');

  const { key, value } = parsed.data;

  if (key === 'timing') {
    const t = value as Record<string, unknown>;
    for (const field of ['morning_start', 'morning_end', 'night_start', 'night_end']) {
      if (typeof t[field] === 'string' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t[field] as string)) {
        return error(`Invalid value for ${field}.`);
      }
    }
    if (Number(t.slot_duration_minutes) !== 60) {
      return error('Slot duration is fixed at exactly 1 hour.');
    }
  }
  if (key === 'pricing') {
    for (const field of ['morning', 'night']) {
      const amount = Number((value as Record<string, unknown>)[field]);
      if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
        return error(`Invalid price for ${field}.`);
      }
    }
  }
  if (key === 'owner') {
    const number = String((value as Record<string, unknown>).whatsapp_number ?? '');
    if (!/^\d{10,15}$/.test(number.replace(/\D/g, ''))) {
      return error('Enter a valid WhatsApp number in international format.');
    }
  }

  await updateSetting(key, value, auth.user!.username);
  await logActivity(auth.user!.id, 'SETTINGS_UPDATE', `Updated ${key}`, null);

  if (key === 'timing' || key === 'pricing' || key === 'booking') {
    try {
      await regenerateFutureSlots();
    } catch (err) {
      console.error('[settings] slot regeneration failed', err);
    }
  }

  const settings = await getSettings(true);
  return json({ ok: true, settings });
}
