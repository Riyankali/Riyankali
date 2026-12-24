import { checkOrigin, error, isSecureRequest, json, limit, parseJson, requireAdmin } from '@/lib/api';
import { config } from '@/lib/config';
import {
  getOwnerNumber,
  getWhatsappRuntime,
  saveWhatsappCredentials,
} from '@/lib/settings';
import { logActivity } from '@/lib/auth';
import { sendMessage } from '@/lib/whatsapp';
import { E } from '@/lib/emoji';
import { clientIp, normalizeWhatsappNumber } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/** Status of the WhatsApp connection. Never returns secret values. */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;

  const wa = await getWhatsappRuntime();
  const proto = isSecureRequest(req) ? 'https' : 'http';
  const host = req.headers.get('host') ?? new URL(config.appUrl).host;
  const appUrl = `${proto}://${host}`;
  return json({
    ok: true,
    mode: wa.mode,
    provider: wa.provider,
    configured: wa.configured,
    fromDatabase: wa.fromDatabase,
    hasAccessToken: Boolean(wa.accessToken),
    hasPhoneNumberId: Boolean(wa.phoneNumberId),
    hasAppSecret: Boolean(wa.appSecret),
    ownerNumber: await getOwnerNumber(),
    env: {
      provider: config.whatsapp.provider,
      verifyToken: config.whatsapp.verifyToken,
      accessTokenSet: Boolean(config.whatsapp.accessToken),
      phoneNumberIdSet: Boolean(config.whatsapp.phoneNumberId),
    },
    webhookUrl: `${appUrl}/api/whatsapp/webhook`,
    apiVersion: wa.apiVersion,
  });
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`whatsapp_admin:${clientIp(req)}`, 20, 60_000);
  if (denied) return denied;

  const body = await parseJson<{
    action?: string;
    accessToken?: string;
    phoneNumberId?: string;
    appSecret?: string;
    provider?: string;
    to?: string;
  }>(req);
  const action = body?.action ?? 'save';
  const wa = await getWhatsappRuntime(true);

  if (action === 'save') {
    await saveWhatsappCredentials(
      {
        accessToken: body?.accessToken,
        phoneNumberId: body?.phoneNumberId,
        appSecret: body?.appSecret,
        provider: body?.provider,
      },
      auth.user!.username,
    );
    await logActivity(auth.user!.id, 'WHATSAPP_CREDENTIALS_SAVED', 'Updated WhatsApp connection', null);
    const fresh = await getWhatsappRuntime(true);
    return json({
      ok: true,
      mode: fresh.mode,
      configured: fresh.configured,
      fromDatabase: fresh.fromDatabase,
      message: fresh.configured
        ? 'WhatsApp credentials saved. The app will now send real messages through the Meta Cloud API.'
        : 'Saved. Add both an access token and a phone number ID to go live.',
    });
  }

  if (action === 'test') {
    const to = normalizeWhatsappNumber(body?.to || (await getOwnerNumber()));
    if (!to) return error('No recipient number provided.');
    const text = [
      `${E.cricket} GULLY TURF GKL - TEST MESSAGE`,
      '',
      'If you are reading this, the WhatsApp connection is working.',
      `Mode: ${wa.mode}`,
      `Time: ${new Date().toISOString()}`,
    ].join('\n');
    const message = await sendMessage({ to, type: 'custom', body: text });
    return json({
      ok: true,
      mode: wa.mode,
      status: message.status,
      recipient: message.recipient,
      error: message.error ?? null,
      message:
        wa.mode === 'local'
          ? 'Local mode: no real message is sent. The entry was recorded in the WhatsApp log so you can inspect the exact content.'
          : message.status === 'sent'
            ? 'Test message sent successfully.'
            : `Sending failed: ${message.error ?? 'unknown error'}`,
    });
  }

  if (action === 'verify') {
    if (!wa.configured) {
      return error('Add an access token and a phone number ID first.', 400);
    }
    const url = `https://graph.facebook.com/${wa.apiVersion}/${wa.phoneNumberId}?fields=display_phone_number,quality_rating,verified_name`;
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${wa.accessToken}` },
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string; code?: number };
        display_phone_number?: string;
        verified_name?: string;
        quality_rating?: string;
      };
      if (!res.ok) {
        return error(
          data.error?.message || `Meta API error ${res.status}`,
          400,
          { mode: wa.mode },
        );
      }
      return json({
        ok: true,
        mode: wa.mode,
        phoneNumber: data.display_phone_number,
        verifiedName: data.verified_name,
        qualityRating: data.quality_rating,
      });
    } catch (err) {
      return error(err instanceof Error ? err.message : 'Could not reach the Meta API.', 400);
    }
  }

  return error('Unknown action.', 422);
}
