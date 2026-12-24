import { z } from 'zod';
import { checkOrigin, error, json, limit, parseJson } from '@/lib/api';
import { logActivity } from '@/lib/auth';
import { sendMessage } from '@/lib/whatsapp';
import { getSettings } from '@/lib/settings';
import { E } from '@/lib/emoji';
import { clientIp, normalizeMobile, normalizeWhatsappNumber } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const schema = z.object({
  name: z.string().trim().min(2).max(60),
  mobile: z.string().trim().min(10).max(20),
  message: z.string().trim().min(4).max(500),
});

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const denied = limit(`contact:${clientIp(req)}`, 6, 60_000);
  if (denied) return denied;

  const body = await parseJson(req);
  if (!body) return error('Invalid request body.');
  const parsed = schema.safeParse(body);
  if (!parsed.success) return error('Please fill in your name, mobile and message.');

  const { name, mobile, message } = parsed.data;
  if (!normalizeMobile(mobile)) return error('Enter a valid 10-digit mobile number.');

  const settings = await getSettings();
  const owner = normalizeWhatsappNumber(settings.owner.whatsapp_number);
  const text = `${E.mail} NEW WEBSITE ENQUIRY\n\nFrom: ${name}\nMobile: +91 ${mobile}\n\n${message}`;

  try {
    await sendMessage({
      to: owner,
      type: 'contact_enquiry',
      body: text,
    });
  } catch (err) {
    await logActivity(null, 'CONTACT_ENQUIRY', text, clientIp(req));
    console.error('[contact] WhatsApp delivery failed', err);
  }
  await logActivity(null, 'CONTACT_ENQUIRY', `${name} (${mobile}): ${message}`, clientIp(req));

  return json({ ok: true, message: 'Thanks! We will get back to you shortly.' });
}
