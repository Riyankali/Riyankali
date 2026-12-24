import { createHmac } from 'crypto';
import { error, json } from '@/lib/api';
import { config } from '@/lib/config';
import { getDb } from '@/lib/db';
import { getWhatsappRuntime } from '@/lib/settings';
import { handleOwnerMessage, sendMessage } from '@/lib/whatsapp';
import { normalizeWhatsappNumber } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/** Meta WhatsApp Business Cloud API webhook verification (GET). */
export async function GET(req: Request) {
  const wa = await getWhatsappRuntime();
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  if (mode === 'subscribe' && token === wa.verifyToken) {
    return new Response(challenge ?? 'ok', { status: 200 });
  }
  return error('Invalid verification token.', 403);
}

function verifyMetaSignature(raw: string, signature: string | null, appSecret: string): boolean {
  if (!signature || !appSecret) return false;
  const expected = createHmac('sha256', appSecret).update(raw).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.replace(/^sha256=/, ''));
  return a.length === b.length && a.equals(b);
}

/** Meta webhook (POST) or local simulator ingress. */
export async function POST(req: Request) {
  const raw = await req.text();
  const wa = await getWhatsappRuntime();

  if (wa.mode === 'meta') {
    if (!verifyMetaSignature(raw, req.headers.get('x-hub-signature-256'), wa.appSecret)) {
      return error('Invalid webhook signature.', 401);
    }
    let payload: {
      entry?: Array<{ changes?: Array<{ value?: { messages?: Array<Record<string, unknown>> } }> }>;
    };
    try {
      payload = JSON.parse(raw);
    } catch {
      return error('Invalid JSON.');
    }
    const messages = payload.entry?.[0]?.changes?.[0]?.value?.messages ?? [];
    const db = await getDb();
    for (const message of messages) {
      // Meta retries webhooks; a message id must only ever be acted on once.
      const eventId = String(message.id ?? '');
      if (eventId) {
        const inserted = await db.run(
          `INSERT INTO processed_webhook_events (id, channel, created_at)
           VALUES (?, 'whatsapp', ?) ON CONFLICT(id) DO NOTHING`,
          [eventId, new Date().toISOString()],
        );
        if (inserted.changes === 0) continue;
      }
      const from = normalizeWhatsappNumber(String(message.from ?? ''));
      const type = String(message.type ?? '');
      let text = '';
      if (type === 'text') {
        text = String((message.text as { body?: string })?.body ?? '');
      } else if (type === 'interactive') {
        const interactive = message.interactive as {
          type?: string;
          button_reply?: { id?: string; title?: string };
          list_reply?: { id?: string };
        };
        text = interactive.button_reply?.id ?? interactive.list_reply?.id ?? '';
      } else if (type === 'button') {
        text = String((message.button as { payload?: string })?.payload ?? '');
      }
      if (!from || !text) continue;
      const result = await handleOwnerMessage(from, text);
      if (result.reply && !result.unauthorized) {
        await sendMessage({
          to: from,
          type: 'command_reply',
          body: result.reply,
        });
      }
    }
    return json({ ok: true });
  }

  // Local / simulator ingress: requires the shared secret header.
  const simKey = req.headers.get('x-gt-sim-key');
  const authorized = simKey && simKey === config.sessionSecret;
  const allowPublic = process.env.ALLOW_PUBLIC_WHATSAPP_SIM === 'true';
  if (!authorized && !allowPublic) {
    return error('Simulator is disabled. Set WHATSAPP_PROVIDER=meta or provide the simulator key.', 401);
  }
  let body: { from?: string; text?: string };
  try {
    body = JSON.parse(raw);
  } catch {
    return error('Invalid JSON.');
  }
  if (!body.from || !body.text) return error('from and text are required.');
  const result = await handleOwnerMessage(normalizeWhatsappNumber(body.from), body.text);
  return json(result);
}
