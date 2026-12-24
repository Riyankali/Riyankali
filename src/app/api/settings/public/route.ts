import { json } from '@/lib/api';
import { config } from '@/lib/config';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = await getSettings(true);
  return json({
    ok: true,
    business: settings.business,
    pricing: settings.pricing,
    timing: settings.timing,
    booking: settings.booking,
    payment: {
      online_enabled: settings.payment.online_enabled && config.razorpay.configured
        ? true
        : settings.payment.online_enabled,
      pay_at_turf_enabled: settings.payment.pay_at_turf_enabled,
      test_mode: !config.razorpay.configured,
    },
    whatsapp: {
      mode: config.whatsapp.mode,
      owner_number: settings.owner.whatsapp_number,
    },
    integrations: {
      whatsapp_configured: config.whatsapp.configured,
      razorpay_configured: config.razorpay.configured,
      email_configured: config.email.configured,
      database: config.db.driver,
    },
  });
}
