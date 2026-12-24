// ============================================================================
// GULLY TURF GKL - Schema creation + idempotent seed
// Applied automatically on first boot for both SQLite and PostgreSQL/Supabase.
// The equivalent production DDL (with Row Level Security) lives in
// supabase/schema.sql.
// ============================================================================
import bcrypt from 'bcryptjs';
import { config } from '../config';
import type { Db } from './index';

function ddl(dialect: 'sqlite' | 'postgres'): string[] {
  const jsonType = dialect === 'postgres' ? 'JSONB' : 'TEXT';
  return [
    `CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL UNIQUE,
      email TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,

    `CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT,
      password_hash TEXT NOT NULL,
      name TEXT,
      role TEXT NOT NULL DEFAULT 'admin',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    )`,

    `CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_mobile TEXT NOT NULL,
      customer_email TEXT,
      players INTEGER NOT NULL DEFAULT 1,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      amount INTEGER NOT NULL,
      session TEXT NOT NULL DEFAULT 'NIGHT',
      confirmation_method TEXT,
      payment_method TEXT NOT NULL DEFAULT 'turf',
      payment_status TEXT NOT NULL DEFAULT 'PENDING',
      status TEXT NOT NULL DEFAULT 'PENDING',
      confirmed_at TEXT,
      decided_by TEXT,
      rejection_reason TEXT,
      expires_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,

    // Database-level protection: two active bookings can never share one slot.
    `CREATE UNIQUE INDEX IF NOT EXISTS bookings_active_slot_uq
       ON bookings(booking_date, start_time)
       WHERE status IN ('PENDING','CONFIRMED')`,
    `CREATE INDEX IF NOT EXISTS bookings_date_idx ON bookings(booking_date)`,
    `CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings(status)`,
    `CREATE INDEX IF NOT EXISTS bookings_mobile_idx ON bookings(customer_mobile)`,
    `CREATE INDEX IF NOT EXISTS bookings_created_idx ON bookings(created_at)`,

    `CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'razorpay',
      order_id TEXT,
      payment_id TEXT,
      signature TEXT,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      raw ${jsonType},
      created_at TEXT NOT NULL,
      paid_at TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS payments_booking_idx ON payments(booking_id)`,
    `CREATE INDEX IF NOT EXISTS payments_order_idx ON payments(order_id)`,

    `CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id TEXT PRIMARY KEY,
      booking_id TEXT REFERENCES bookings(id) ON DELETE CASCADE,
      direction TEXT NOT NULL DEFAULT 'outbound',
      recipient TEXT NOT NULL,
      message_type TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      provider TEXT NOT NULL DEFAULT 'local',
      provider_message_id TEXT,
      error TEXT,
      created_at TEXT NOT NULL,
      sent_at TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS wa_booking_idx ON whatsapp_messages(booking_id)`,
    `CREATE INDEX IF NOT EXISTS wa_status_idx ON whatsapp_messages(status)`,

    `CREATE TABLE IF NOT EXISTS approval_logs (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL,
      action TEXT NOT NULL,
      actor TEXT NOT NULL,
      actor_detail TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS approval_booking_idx ON approval_logs(booking_id)`,
    `CREATE INDEX IF NOT EXISTS approval_created_idx ON approval_logs(created_at)`,

    `CREATE TABLE IF NOT EXISTS time_slots (
      id TEXT PRIMARY KEY,
      slot_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      is_blocked INTEGER NOT NULL DEFAULT 0,
      block_reason TEXT,
      source TEXT NOT NULL DEFAULT 'auto',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS time_slots_uq ON time_slots(slot_date, start_time)`,
    `CREATE INDEX IF NOT EXISTS time_slots_date_idx ON time_slots(slot_date)`,

    `CREATE TABLE IF NOT EXISTS turf_settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    )`,

    // Idempotency for Meta webhook retries: a message id is processed once.
    `CREATE TABLE IF NOT EXISTS processed_webhook_events (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL DEFAULT 'whatsapp',
      created_at TEXT NOT NULL
    )`,

    `CREATE TABLE IF NOT EXISTS counters (
      key TEXT PRIMARY KEY,
      value INTEGER NOT NULL
    )`,

    `CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      admin_user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS sessions_user_idx ON admin_sessions(admin_user_id)`,

    `CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      admin_user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    )`,

    `CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id TEXT PRIMARY KEY,
      admin_user_id TEXT,
      action TEXT NOT NULL,
      details TEXT,
      ip TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS activity_created_idx ON admin_activity_logs(created_at)`,
  ];
}

export const DEFAULT_SETTINGS = {
  pricing: { morning: 350, night: 550 },
  // Operating hours 09:00-23:00, one 1-hour slot per hour.
  // morning_* / night_* are the pricing windows; together they cover the
  // whole operating day so slots run continuously 09:00 to 22:00.
  timing: {
    morning_start: '09:00',
    morning_end: '12:00',
    night_start: '12:00',
    night_end: '23:00',
    slot_duration_minutes: 60,
    slot_interval_minutes: 60,
  },
  booking: {
    max_days_ahead: 30,
    pending_expiry_minutes: 20,
    min_players: 1,
    max_players: 22,
    require_players: true,
    allow_past_day_booking: false,
  },
  owner: { whatsapp_number: config.ownerWhatsappNumber },
  business: {
    name: 'GULLY TURF GKL',
    tagline: 'Play. Practice. Perform.',
    phone: '+91 93533 97622',
    phone_raw: '919353397622',
    instagram: 'gullyturf.gkl01',
    instagram_url: 'https://instagram.com/gullyturf.gkl01',
    address_line1: 'Opposite G. H Function Hall',
    address_line2: 'Hyderabad Road, Gurmitkal',
    address_line3: 'Karnataka',
    city: 'Gurmitkal',
    pincode: '585214',
    maps_query: 'G. H Function Hall, Hyderabad Road, Gurmitkal, Karnataka 585214',
    maps_embed_url:
      'https://www.google.com/maps?q=' +
      encodeURIComponent('G. H Function Hall, Hyderabad Road, Gurmitkal, Karnataka 585214') +
      '&output=embed',
    email: 'bookings@gullyturf.in',
  },
  payment: {
    online_enabled: true,
    pay_at_turf_enabled: true,
    currency: 'INR',
    test_mode: !config.razorpay.configured,
  },
  notifications: {
    customer_confirmation_enabled: true,
    customer_rejection_enabled: true,
    owner_notification_enabled: true,
    expiry_notification_enabled: true,
    expiry_minutes_before: 15,
  },
};

function settingValue(key: string): string {
  switch (key) {
    case 'pricing':
      return JSON.stringify(DEFAULT_SETTINGS.pricing);
    case 'timing':
      return JSON.stringify(DEFAULT_SETTINGS.timing);
    case 'booking':
      return JSON.stringify(DEFAULT_SETTINGS.booking);
    case 'owner':
      return JSON.stringify(DEFAULT_SETTINGS.owner);
    case 'business':
      return JSON.stringify(DEFAULT_SETTINGS.business);
    case 'payment':
      return JSON.stringify(DEFAULT_SETTINGS.payment);
    case 'notifications':
      return JSON.stringify(DEFAULT_SETTINGS.notifications);
    default:
      return '{}';
  }
}

export async function applySchema(db: Db): Promise<void> {
  for (const statement of ddl(db.dialect)) {
    await db.exec(statement);
  }

  const now = new Date().toISOString();

  // Add columns introduced after the first release (SQLite has no
  // "ADD COLUMN IF NOT EXISTS", so inspect the table first).
  const columns = await db.all<{ name?: string; column_name?: string }>(
    db.dialect === 'postgres'
      ? "SELECT column_name FROM information_schema.columns WHERE table_name = 'bookings'"
      : 'PRAGMA table_info(bookings)',
  );
  const bookingColumns = new Set(columns.map((c) => c.name ?? c.column_name ?? ''));
  if (!bookingColumns.has('session')) {
    await db.exec(`ALTER TABLE bookings ADD COLUMN session TEXT NOT NULL DEFAULT 'NIGHT'`);
  }
  if (!bookingColumns.has('confirmation_method')) {
    await db.exec('ALTER TABLE bookings ADD COLUMN confirmation_method TEXT');
  }
  if (bookingColumns.has('owner_approval_time') && !bookingColumns.has('confirmed_at')) {
    await db.exec('ALTER TABLE bookings RENAME COLUMN owner_approval_time TO confirmed_at');
  }

  // Migrate legacy randomly-generated slot ids to the deterministic
  // slot_YYYYMMDD_HHMM form so a slot id survives restarts / DB resets.
  // (bookings reference date + start_time, never the slot id, so this is safe.)
  const legacySlots = await db.all<{ id: string; slot_date: string; start_time: string }>(
    'SELECT id, slot_date, start_time FROM time_slots',
  );
  for (const row of legacySlots) {
    const target =
      'slot_' + row.slot_date.replace(/-/g, '') + '_' + row.start_time.replace(':', '');
    if (target === row.id) continue;
    const clash = await db.get('SELECT id FROM time_slots WHERE id = ?', [target]);
    if (clash) continue;
    await db.run('UPDATE time_slots SET id = ? WHERE id = ?', [target, row.id]);
  }

  // Seed the default admin (idempotent).
  const existing = await db.get('SELECT id FROM admin_users WHERE username = ?', [
    config.bootstrapAdmin.username,
  ]);
  if (!existing) {
    await db.run(
      `INSERT INTO admin_users (id, username, email, password_hash, name, role, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 'owner', 1, ?)`,
      [
        'admin_' + '0001',
        config.bootstrapAdmin.username,
        'admin@gullyturf.in',
        bcrypt.hashSync(config.bootstrapAdmin.password, 10),
        'Turf Owner',
        now,
      ],
    );
  }

  // Booking id counter -> first id is GKL1001.
  await db.run(
    `INSERT INTO counters (key, value) VALUES ('booking_id', 1000)
     ON CONFLICT(key) DO NOTHING`,
  );

  for (const key of [
    'pricing',
    'timing',
    'booking',
    'owner',
    'business',
    'payment',
    'notifications',
  ]) {
    await db.run(
      `INSERT INTO turf_settings (key, value, updated_at, updated_by)
       VALUES (?, ?, ?, 'system')
       ON CONFLICT(key) DO NOTHING`,
      [key, settingValue(key), now],
    );
  }
}
