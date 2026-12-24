// ============================================================================
// GULLY TURF GKL - Runtime configuration (server-only)
// Never import this file from a client component: it contains secrets.
// ============================================================================

function env(key: string, fallback = ''): string {
  return process.env[key] ?? fallback;
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export const config = {
  nodeEnv: env('NODE_ENV', 'development'),
  isProd: env('NODE_ENV') === 'production',
  appUrl: env('APP_URL', 'http://localhost:3000').replace(/\/+$/, ''),
  sessionSecret: env('SESSION_SECRET', 'gully-turf-dev-secret-change-me'),
  sessionCookieName: 'gt_admin_session',
  sessionTtlHours: 12,
  /** Authorised owner WhatsApp number, exactly as configured (digits only). */
  ownerWhatsappNumber: digitsOnly(env('OWNER_WHATSAPP_NUMBER', '919353397622')),

  db: {
    driver: env('DATABASE_DRIVER', 'sqlite').toLowerCase() as 'sqlite' | 'postgres',
    sqlitePath: env('DATABASE_PATH', './data/gullyturf.db'),
    url: env('DATABASE_URL', ''),
  },

  supabase: {
    url: env('NEXT_PUBLIC_SUPABASE_URL', ''),
    anonKey: env('NEXT_PUBLIC_SUPABASE_ANON_KEY', ''),
    serviceKey: env('SUPABASE_SERVICE_ROLE_KEY', ''),
    get configured() {
      return Boolean(this.url && this.serviceKey);
    },
  },

  whatsapp: {
    provider: env('WHATSAPP_PROVIDER', 'auto').toLowerCase() as 'meta' | 'local' | 'auto',
    accessToken: env('WHATSAPP_ACCESS_TOKEN', ''),
    phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID', ''),
    appSecret: env('WHATSAPP_APP_SECRET', ''),
    verifyToken: env('WHATSAPP_VERIFY_TOKEN', 'gully-turf-verify-token'),
    businessAccountId: env('WHATSAPP_BUSINESS_ACCOUNT_ID', ''),
    apiVersion: 'v21.0',
    get configured() {
      return Boolean(this.accessToken && this.phoneNumberId);
    },
    get mode(): 'meta' | 'local' {
      if (this.provider === 'meta') return 'meta';
      if (this.provider === 'local') return 'local';
      return this.configured ? 'meta' : 'local';
    },
  },

  razorpay: {
    keyId: env('RAZORPAY_KEY_ID', ''),
    keySecret: env('RAZORPAY_KEY_SECRET', ''),
    webhookSecret: env('RAZORPAY_WEBHOOK_SECRET', ''),
    mode: env('RAZORPAY_MODE', 'test'),
    get configured() {
      return Boolean(this.keyId && this.keySecret);
    },
  },

  email: {
    resendKey: env('RESEND_API_KEY', ''),
    from: env('EMAIL_FROM', 'Gully Turf GKL <bookings@gullyturf.in>'),
    get configured() {
      return Boolean(this.resendKey);
    },
  },

  bootstrapAdmin: {
    username: env('ADMIN_BOOTSTRAP_USERNAME', 'admin'),
    password: env('ADMIN_BOOTSTRAP_PASSWORD', 'GullyTurf@2024'),
  },
};

export function publicConfig() {
  return {
    appUrl: config.appUrl,
    business: {
      name: 'GULLY TURF GKL',
      phoneDisplay: '+91 93533 97622',
      phoneRaw: '919353397622',
      instagram: 'gullyturf.gkl01',
      instagramUrl: 'https://instagram.com/gullyturf.gkl01',
      mapsQuery: 'G. H Function Hall, Hyderabad Road, Gurmitkal, Karnataka 585214',
    },
    whatsappMode: config.whatsapp.mode,
    paymentMode: config.razorpay.configured ? 'live' : 'test',
  };
}
