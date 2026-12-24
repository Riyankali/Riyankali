// ============================================================================
// GULLY TURF GKL - Booking domain logic (database only, no messaging here)
// ============================================================================
import { getDb, type Db } from './db';
import { getSettings } from './settings';
import { ensureSlotsForDate, getSlotsForDate, priceForTime, pricingLabel } from './slots';
import type {
  AdminStats,
  Booking,
  BookingStatus,
  ConfirmationMethod,
  PaymentStatus,
  PaymentMethod,
  Session,
} from './types';
import {
  addDaysYmd,
  addHoursToTime,
  digitsOnly,
  isValidYmd,
  nowIso,
  normalizeMobile,
  timeToMinutes,
  todayYmd,
  uid,
} from './utils';

export interface CreateBookingInput {
  date: string;
  slotId?: string;
  startTime?: string;
  name: string;
  mobile: string;
  email?: string | null;
  players: number;
  paymentMethod: PaymentMethod;
  notes?: string | null;
}

export type CreateBookingResult =
  | { ok: true; booking: Booking }
  | { ok: false; error: string; code: string };

const ACTIVE_STATUSES = `('PENDING','CONFIRMED')`;

function overlapCondition(alias: string) {
  return `${alias}.start_time < CASE WHEN ? = '00:00' THEN '24:00' ELSE ? END
      AND CASE WHEN ${alias}.end_time = '00:00' THEN '24:00' ELSE ${alias}.end_time END > ?`;
}

async function nextBookingId(db: Db): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const row = await db.get<{ value: number }>('SELECT value FROM counters WHERE key = ?', [
      'booking_id',
    ]);
    const current = Number(row?.value ?? 1000);
    const next = current + 1;
    const res = await db.run('UPDATE counters SET value = ? WHERE key = ? AND value = ?', [
      next,
      'booking_id',
      current,
    ]);
    if (res.changes === 1) return 'GKL' + next;
  }
  throw new Error('Unable to allocate a booking id');
}

function isUniqueViolation(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes('UNIQUE constraint failed') ||
    message.includes('duplicate key value') ||
    message.includes('23505')
  );
}

export async function createBooking(input: CreateBookingInput): Promise<CreateBookingResult> {
  const settings = await getSettings();
  const name = input.name.trim();
  const mobile = normalizeMobile(input.mobile);
  const email = input.email?.trim() || null;

  if (!name || name.length < 2 || name.length > 60) {
    return { ok: false, error: 'Please enter a valid full name.', code: 'invalid_name' };
  }
  if (!mobile) {
    return { ok: false, error: 'Enter a valid 10-digit mobile number.', code: 'invalid_mobile' };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: 'Enter a valid email address.', code: 'invalid_email' };
  }
  if (!isValidYmd(input.date)) {
    return { ok: false, error: 'Please choose a valid date.', code: 'invalid_date' };
  }
  const today = todayYmd();
  const maxDate = addDaysYmd(today, Math.max(0, settings.booking.max_days_ahead));
  if (input.date < today) {
    return { ok: false, error: 'Please choose a date that is not in the past.', code: 'past_date' };
  }
  if (input.date > maxDate) {
    return {
      ok: false,
      error: `Bookings open only up to ${settings.booking.max_days_ahead} days in advance.`,
      code: 'too_far',
    };
  }
  const players = Math.floor(Number(input.players));
  if (!Number.isFinite(players) || players < settings.booking.min_players || players > settings.booking.max_players) {
    return {
      ok: false,
      error: `Players must be between ${settings.booking.min_players} and ${settings.booking.max_players}.`,
      code: 'invalid_players',
    };
  }
  if (input.paymentMethod !== 'online' && input.paymentMethod !== 'turf') {
    return { ok: false, error: 'Choose a valid payment method.', code: 'invalid_payment' };
  }
  if (input.paymentMethod === 'online' && !settings.payment.online_enabled) {
    return { ok: false, error: 'Online payment is currently unavailable.', code: 'online_disabled' };
  }
  if (input.paymentMethod === 'turf' && !settings.payment.pay_at_turf_enabled) {
    return { ok: false, error: 'Pay at turf is currently unavailable.', code: 'turf_disabled' };
  }

  await ensureSlotsForDate(input.date);
  const slots = await getSlotsForDate(input.date);
  // Resolve by slot id, then fall back to the start time so a page that was
  // loaded before a restart/DB reset (different generated ids) still works.
  let slot = input.slotId ? slots.find((s) => s.id === input.slotId) : undefined;
  if (!slot && input.startTime) slot = slots.find((s) => s.start_time === input.startTime);
  if (!slot && input.slotId) {
    const match = input.slotId.match(/(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})/);
    if (match) {
      const time = `${match[4]}:${match[5]}`;
      slot = slots.find((s) => s.start_time === time);
    }
  }
  if (!slot) {
    return { ok: false, error: 'This slot is not available. Please pick another time.', code: 'slot_missing' };
  }
  if (!slot.available) {
    const reason =
      slot.reason === 'blocked'
        ? 'This slot has been blocked by the turf.'
        : slot.reason === 'booked'
          ? 'Sorry, this slot was just booked by someone else.'
          : 'This slot has already passed.';
    return { ok: false, error: reason, code: 'slot_unavailable' };
  }

  const duration = settings.timing.slot_duration_minutes || 60;
  const end = addHoursToTime(slot.start_time, duration / 60);
  const amount = priceForTime(settings, slot.start_time);
  const session: Session =
    pricingLabel(settings, slot.start_time) === 'morning' ? 'MORNING' : 'NIGHT';
  const now = nowIso();
  const expiresAt = new Date(Date.now() + settings.booking.pending_expiry_minutes * 60_000).toISOString();

  const db = await getDb();
  try {
    return await db.withTransaction(async (tx) => {
      // Re-check inside the transaction (DB-level protection).
      const clash = await tx.get<{ id: string }>(
        `SELECT id FROM bookings
          WHERE booking_date = ? AND status IN ${ACTIVE_STATUSES}
            AND ${overlapCondition('bookings')}
            AND (status = 'CONFIRMED' OR expires_at IS NULL OR expires_at > ?)`,
        [input.date, end, end, slot.start_time, now],
      );
      if (clash) {
        return {
          ok: false,
          error: 'Sorry, this slot was just booked by someone else. Please pick another time.',
          code: 'slot_unavailable',
        };
      }
      const blocked = await tx.get<{ id: string }>(
        'SELECT id FROM time_slots WHERE id = ? AND is_blocked = 1',
        [slot.id],
      );
      if (blocked) {
        return { ok: false, error: 'This slot has been blocked by the turf.', code: 'slot_blocked' };
      }

      const customerId = uid('cust_');
      await tx.run(
        `INSERT INTO customers (id, name, mobile, email, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(mobile) DO UPDATE SET
           name = excluded.name,
           email = COALESCE(excluded.email, customers.email),
           updated_at = excluded.updated_at`,
        [customerId, name, mobile, email, now, now],
      );
      const customer = await tx.get<{ id: string }>('SELECT id FROM customers WHERE mobile = ?', [
        mobile,
      ]);

      const bookingId = await nextBookingId(tx);
      await tx.run(
        `INSERT INTO bookings (
           id, customer_id, customer_name, customer_mobile, customer_email, players,
           booking_date, start_time, end_time, duration_minutes, amount, session,
           payment_method, payment_status, status, expires_at, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PENDING', ?, ?, ?, ?)`,
        [
          bookingId,
          customer?.id ?? null,
          name,
          mobile,
          email,
          players,
          input.date,
          slot.start_time,
          end,
          duration,
          amount,
          session,
          input.paymentMethod,
          expiresAt,
          input.notes ?? null,
          now,
          now,
        ],
      );
      await tx.run(
        `INSERT INTO approval_logs (id, booking_id, action, actor, actor_detail, notes, created_at)
         VALUES (?, ?, 'REQUEST', 'customer', ?, 'Booking request created', ?)`,
        [uid('log_'), bookingId, mobile, now],
      );

      const booking = await tx.get<Booking>('SELECT * FROM bookings WHERE id = ?', [bookingId]);
      return { ok: true, booking: booking! };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return {
        ok: false,
        error: 'Sorry, this slot was just booked by someone else. Please pick another time.',
        code: 'slot_unavailable',
      };
    }
    throw err;
  }
}

// ----------------------------------------------------------------- reads ---

export async function getBooking(id: string): Promise<Booking | null> {
  const db = await getDb();
  const row = await db.get<Booking>('SELECT * FROM bookings WHERE id = ?', [id.toUpperCase()]);
  return row ?? null;
}

export async function findBookingForCustomer(
  id: string,
  mobile: string,
): Promise<Booking | null> {
  const normalized = normalizeMobile(mobile);
  if (!normalized) return null;
  const db = await getDb();
  const row = await db.get<Booking>(
    'SELECT * FROM bookings WHERE id = ? AND customer_mobile = ?',
    [id.toUpperCase(), normalized],
  );
  return row ?? null;
}

export interface ListFilters {
  search?: string;
  status?: string;
  date?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export async function listBookings(filters: ListFilters = {}) {
  const db = await getDb();
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    const term = filters.search.trim();
    const normalized = normalizeMobile(term);
    where.push(
      `(customer_name LIKE ? OR id LIKE ? ${normalized ? 'OR customer_mobile = ?' : ''})`,
    );
    params.push(`%${term}%`, `%${term.toUpperCase()}%`);
    if (normalized) params.push(normalized);
  }
  if (filters.status && filters.status !== 'ALL') {
    where.push('status = ?');
    params.push(filters.status);
  }
  if (filters.date) {
    where.push('booking_date = ?');
    params.push(filters.date);
  }
  if (filters.from) {
    where.push('booking_date >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    where.push('booking_date <= ?');
    params.push(filters.to);
  }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(200, Math.max(1, filters.limit || 25));
  const offset = (page - 1) * limit;

  const total = await db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM bookings ${clause}`, params);
  const rows = await db.all<Booking>(
    `SELECT * FROM bookings ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return { bookings: rows, total: Number(total?.count ?? 0), page, limit };
}

export async function getCustomerBookings(mobile: string): Promise<Booking[]> {
  const normalized = normalizeMobile(mobile);
  if (!normalized) return [];
  const db = await getDb();
  return db.all<Booking>(
    'SELECT * FROM bookings WHERE customer_mobile = ? ORDER BY booking_date DESC, start_time DESC',
    [normalized],
  );
}

// -------------------------------------------------------------- transitions -

export interface TransitionResult {
  ok: boolean;
  reason?:
    | 'not_found'
    | 'not_pending'
    | 'already_confirmed'
    | 'already_rejected'
    | 'already_cancelled'
    | 'slot_taken'
    | 'invalid';
  booking?: Booking;
}

async function logAction(
  db: Db,
  bookingId: string,
  action: string,
  actor: string,
  detail: string | null,
  notes: string | null,
) {
  await db.run(
    `INSERT INTO approval_logs (id, booking_id, action, actor, actor_detail, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [uid('log_'), bookingId, action, actor, detail, notes, nowIso()],
  );
}

export async function approveBooking(
  id: string,
  actor: string,
  detail: string | null,
): Promise<TransitionResult> {
  const db = await getDb();
  const now = nowIso();
  const result = await db.withTransaction(async (tx) => {
    const booking = await tx.get<Booking>('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!booking) return { ok: false as const, reason: 'not_found' as const };
    if (booking.status === 'CONFIRMED') {
      return { ok: true as const, reason: 'already_confirmed' as const, booking };
    }
    if (booking.status !== 'PENDING') {
      return { ok: false as const, reason: 'not_pending' as const, booking };
    }
    const clash = await tx.get<{ id: string }>(
      `SELECT id FROM bookings
        WHERE booking_date = ? AND start_time = ? AND id <> ? AND status IN ${ACTIVE_STATUSES}`,
      [booking.booking_date, booking.start_time, id],
    );
    if (clash) return { ok: false as const, reason: 'slot_taken' as const, booking };

    const method: ConfirmationMethod = actor === 'owner_whatsapp' ? 'WHATSAPP_DONE' : 'ADMIN';
    await tx.run(
      `UPDATE bookings
          SET status = 'CONFIRMED', confirmed_at = ?, decided_by = ?,
              confirmation_method = ?, updated_at = ?
        WHERE id = ?`,
      [now, actor, method, now, id],
    );
    await logAction(tx, id, 'APPROVE', actor, detail, null);
    return { ok: true as const, booking: { ...booking, status: 'CONFIRMED' as const } };
  });
  if (result.ok) {
    return { ...result, booking: (await getBooking(id)) ?? result.booking };
  }
  return result;
}

export async function rejectBooking(
  id: string,
  actor: string,
  detail: string | null,
  reason: string | null,
): Promise<TransitionResult> {
  const db = await getDb();
  const now = nowIso();
  const result = await db.withTransaction(async (tx) => {
    const booking = await tx.get<Booking>('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!booking) return { ok: false as const, reason: 'not_found' as const };
    if (booking.status === 'REJECTED') {
      return { ok: true as const, reason: 'already_rejected' as const, booking };
    }
    // Only PENDING bookings can be rejected; a CONFIRMED booking is
    // withdrawn via cancelBooking instead.
    if (booking.status !== 'PENDING') {
      return { ok: false as const, reason: 'not_pending' as const, booking };
    }
    await tx.run(
      `UPDATE bookings
          SET status = 'REJECTED', confirmed_at = NULL, decided_by = ?,
              rejection_reason = ?, updated_at = ?
        WHERE id = ?`,
      [actor, reason, now, id],
    );
    await logAction(tx, id, 'REJECT', actor, detail, reason);
    return { ok: true as const, booking: { ...booking, status: 'REJECTED' as const } };
  });
  if (result.ok) return { ...result, booking: (await getBooking(id)) ?? result.booking };
  return result;
}

export async function cancelBooking(
  id: string,
  actor: string,
  detail: string | null,
  reason: string | null,
): Promise<TransitionResult> {
  const db = await getDb();
  const now = nowIso();
  const result = await db.withTransaction(async (tx) => {
    const booking = await tx.get<Booking>('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!booking) return { ok: false as const, reason: 'not_found' as const };
    if (booking.status === 'CANCELLED') {
      return { ok: true as const, reason: 'already_cancelled' as const, booking };
    }
    await tx.run(
      `UPDATE bookings SET status = 'CANCELLED', decided_by = ?, rejection_reason = ?, updated_at = ?
        WHERE id = ?`,
      [actor, reason, now, id],
    );
    await logAction(tx, id, 'CANCEL', actor, detail, reason);
    return { ok: true as const, booking: { ...booking, status: 'CANCELLED' as const } };
  });
  if (result.ok) return { ...result, booking: (await getBooking(id)) ?? result.booking };
  return result;
}

/** Release every PENDING request whose approval window has elapsed. */
export async function sweepExpiredBookings(): Promise<Booking[]> {
  const db = await getDb();
  const now = nowIso();
  const expired = await db.all<Booking>(
    `SELECT * FROM bookings WHERE status = 'PENDING' AND expires_at IS NOT NULL AND expires_at <= ?`,
    [now],
  );
  for (const booking of expired) {
    await db.withTransaction(async (tx) => {
      await tx.run(`UPDATE bookings SET status = 'EXPIRED', updated_at = ? WHERE id = ? AND status = 'PENDING'`, [
        now,
        booking.id,
      ]);
      await logAction(tx, booking.id, 'EXPIRE', 'system', null, 'Pending approval window elapsed');
    });
  }
  if (expired.length) invalidateStats();
  return expired;
}

export async function updateBookingDetails(
  id: string,
  patch: Partial<Pick<Booking, 'customer_name' | 'customer_mobile' | 'customer_email' | 'players' | 'notes' | 'amount'>>,
): Promise<Booking | null> {
  const db = await getDb();
  const now = nowIso();
  const fields: string[] = [];
  const params: unknown[] = [];
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    fields.push(`${key} = ?`);
    params.push(value);
  }
  if (!fields.length) return getBooking(id);
  params.push(now, id);
  await db.run(`UPDATE bookings SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, params);
  invalidateStats();
  return getBooking(id);
}

export async function setPaymentStatus(
  id: string,
  paymentStatus: PaymentStatus,
  paymentId?: string | null,
): Promise<void> {
  const db = await getDb();
  await db.run(
    `UPDATE bookings SET payment_status = ?, updated_at = ? WHERE id = ?`,
    [paymentStatus, nowIso(), id],
  );
  invalidateStats();
}

// ------------------------------------------------------------------ stats ---

let statsCache: { data: AdminStats; at: number } | null = null;
const STATS_TTL = 4000;

export function invalidateStats(): void {
  statsCache = null;
}

export async function getStats(force = false): Promise<AdminStats> {
  if (!force && statsCache && Date.now() - statsCache.at < STATS_TTL) return statsCache.data;
  await sweepExpiredBookings();
  const db = await getDb();
  const today = todayYmd();
  const row = await db.get<{
    total: number;
    today: number;
    pending: number;
    confirmed: number;
    rejected: number;
    cancelled: number;
    expired: number;
    revenue: number;
    collected: number;
    pending_amount: number;
    players_today: number;
  }>(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN booking_date = ? THEN 1 ELSE 0 END) AS today,
       SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END) AS confirmed,
       SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
       SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled,
       SUM(CASE WHEN status = 'EXPIRED' THEN 1 ELSE 0 END) AS expired,
       SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END) AS revenue,
       SUM(CASE WHEN status = 'CONFIRMED' AND payment_status = 'PAID' THEN amount ELSE 0 END) AS collected,
       SUM(CASE WHEN status = 'CONFIRMED' AND payment_status <> 'PAID' THEN amount ELSE 0 END) AS pending_amount,
       SUM(CASE WHEN booking_date = ? AND status IN ('CONFIRMED','PENDING') THEN players ELSE 0 END) AS players_today
     FROM bookings`,
    [today, today],
  );
  const data: AdminStats = {
    total_bookings: Number(row?.total ?? 0),
    todays_bookings: Number(row?.today ?? 0),
    pending_bookings: Number(row?.pending ?? 0),
    confirmed_bookings: Number(row?.confirmed ?? 0),
    rejected_bookings: Number(row?.rejected ?? 0),
    cancelled_bookings: Number(row?.cancelled ?? 0),
    expired_bookings: Number(row?.expired ?? 0),
    total_revenue: Number(row?.revenue ?? 0),
    collected_revenue: Number(row?.collected ?? 0),
    pending_amount: Number(row?.pending_amount ?? 0),
    player_count_today: Number(row?.players_today ?? 0),
  };
  statsCache = { data, at: Date.now() };
  return data;
}

export interface RevenueReport {
  from: string;
  to: string;
  total: number;
  count: number;
  paid: number;
  byDay: Array<{ date: string; count: number; amount: number; paid: number }>;
  byStatus: Array<{ status: string; count: number; amount: number }>;
  byPaymentMethod: Array<{ method: string; count: number; amount: number }>;
}

export async function getRevenueReport(from: string, to: string): Promise<RevenueReport> {
  const db = await getDb();
  const rows = await db.all<Booking>(
    `SELECT * FROM bookings WHERE booking_date >= ? AND booking_date <= ? ORDER BY booking_date, start_time`,
    [from, to],
  );
  const byDayMap = new Map<string, { date: string; count: number; amount: number; paid: number }>();
  const byStatusMap = new Map<string, { status: string; count: number; amount: number }>();
  const byMethodMap = new Map<string, { method: string; count: number; amount: number }>();
  let total = 0;
  let paid = 0;
  for (const b of rows) {
    const day = byDayMap.get(b.booking_date) ?? {
      date: b.booking_date,
      count: 0,
      amount: 0,
      paid: 0,
    };
    day.count += 1;
    day.amount += b.amount;
    if (b.payment_status === 'PAID') day.paid += b.amount;
    byDayMap.set(b.booking_date, day);

    const st = byStatusMap.get(b.status) ?? { status: b.status, count: 0, amount: 0 };
    st.count += 1;
    st.amount += b.amount;
    byStatusMap.set(b.status, st);

    const m = byMethodMap.get(b.payment_method) ?? {
      method: b.payment_method,
      count: 0,
      amount: 0,
    };
    m.count += 1;
    m.amount += b.amount;
    byMethodMap.set(b.payment_method, m);

    total += b.amount;
    if (b.payment_status === 'PAID') paid += b.amount;
  }
  return {
    from,
    to,
    total,
    count: rows.length,
    paid,
    byDay: [...byDayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    byStatus: [...byStatusMap.values()],
    byPaymentMethod: [...byMethodMap.values()],
  };
}

export async function getApprovalLogs(bookingId: string) {
  const db = await getDb();
  return db.all(
    'SELECT * FROM approval_logs WHERE booking_id = ? ORDER BY created_at DESC',
    [bookingId],
  );
}

export async function getDailyRevenue(days = 7) {
  const to = todayYmd();
  const from = addDaysYmd(to, -(days - 1));
  return getRevenueReport(from, to);
}

export function bookingDurationLabel(booking: Booking): string {
  const mins = booking.duration_minutes || 60;
  if (mins % 60 === 0) return `${mins / 60} Hour${mins / 60 > 1 ? 's' : ''}`;
  return `${mins} Minutes`;
}

export function isMobileValid(mobile: string): boolean {
  return Boolean(normalizeMobile(mobile));
}

export function mobileDigits(mobile: string): string {
  return digitsOnly(mobile);
}
