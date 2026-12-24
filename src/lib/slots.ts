// ============================================================================
// GULLY TURF GKL - Time slot generation + availability engine
// Slots are always exactly 1 hour. Availability is derived from the slot table
// (blocked flags), active bookings (PENDING within expiry / CONFIRMED) and the
// current time. A partial unique index in the bookings table provides the
// database-level guarantee against double booking.
// ============================================================================
import { getDb } from './db';
import { getSettings } from './settings';
import type { Settings, Slot, SlotAvailability } from './types';
import {
  addHoursToTime,
  addDaysYmd,
  isPastSlot,
  minutesToTime,
  nowIso,
  timeInRange,
  timeToMinutes,
  todayYmd,
} from './utils';

/** Deterministic slot id so a page loaded earlier still resolves after a restart. */
export function slotIdFor(date: string, startTime: string): string {
  return 'slot_' + date.replace(/-/g, '') + '_' + startTime.replace(':', '');
}

export function priceForTime(settings: Settings, startTime: string): number {
  const t = settings.timing;
  if (timeInRange(startTime, t.morning_start, t.morning_end)) return settings.pricing.morning;
  return settings.pricing.night;
}

export function pricingLabel(settings: Settings, startTime: string): 'morning' | 'night' {
  const t = settings.timing;
  return timeInRange(startTime, t.morning_start, t.morning_end) ? 'morning' : 'night';
}

/** Build the list of 1-hour start times for a date from the timing settings. */
export function slotsForDate(date: string, settings: Settings): Array<{ start: string; end: string }> {
  const t = settings.timing;
  const duration = t.slot_duration_minutes || 60;
  const interval = t.slot_interval_minutes || duration;
  const out: Array<{ start: string; end: string }> = [];

  const pushWindow = (from: string, to: string) => {
    let cursor = timeToMinutes(from);
    const end = to === '00:00' ? 1440 : timeToMinutes(to);
    let guard = 0;
    while (cursor + duration <= end && guard < 48) {
      out.push({ start: minutesToTime(cursor), end: minutesToTime(cursor + duration) });
      cursor += interval;
      guard += 1;
    }
  };

  pushWindow(t.morning_start, t.morning_end);
  pushWindow(t.night_start, t.night_end);
  return out;
}

/** Make sure slot rows exist for a date (auto-generated ones only). */
export async function ensureSlotsForDate(date: string): Promise<void> {
  const db = await getDb();
  const settings = await getSettings();
  const existing = await db.all<{ start_time: string }>(
    'SELECT start_time FROM time_slots WHERE slot_date = ?',
    [date],
  );
  const have = new Set(existing.map((r) => r.start_time));
  const now = nowIso();
  for (const slot of slotsForDate(date, settings)) {
    if (have.has(slot.start)) continue;
    await db.run(
      `INSERT INTO time_slots (id, slot_date, start_time, end_time, is_blocked, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, 'auto', ?, ?)
       ON CONFLICT(slot_date, start_time) DO NOTHING`,
      [slotIdFor(date, slot.start), date, slot.start, slot.end, now, now],
    );
  }
}

/** Rebuild auto-generated slots for a date after timing settings change. */
export async function regenerateSlotsForDate(date: string): Promise<void> {
  const db = await getDb();
  const settings = await getSettings(true);
  await ensureSlotsForDate(date);
  const wanted = new Set(slotsForDate(date, settings).map((s) => s.start));
  const rows = await db.all<Slot>('SELECT * FROM time_slots WHERE slot_date = ?', [date]);
  for (const row of rows) {
    if (row.source === 'auto' && !wanted.has(row.start_time)) {
      const active = await db.get(
        `SELECT id FROM bookings
         WHERE booking_date = ? AND start_time = ? AND status IN ('PENDING','CONFIRMED')`,
        [date, row.start_time],
      );
      if (!active) {
        await db.run('DELETE FROM time_slots WHERE id = ? AND source = ?', [row.id, 'auto']);
      }
    }
  }
}

export async function regenerateFutureSlots(): Promise<number> {
  const settings = await getSettings(true);
  const days = Math.max(1, settings.booking.max_days_ahead);
  const today = todayYmd();
  for (let i = 0; i < days; i += 1) {
    await regenerateSlotsForDate(addDaysYmd(today, i));
  }
  return days;
}

export async function getSlotById(id: string): Promise<Slot | null> {
  const db = await getDb();
  const row = await db.get<Slot>('SELECT * FROM time_slots WHERE id = ?', [id]);
  return row ?? null;
}

export async function getSlotsForDate(date: string): Promise<SlotAvailability[]> {
  await ensureSlotsForDate(date);
  const db = await getDb();
  const now = nowIso();
  const rows = await db.all<SlotAvailability>(
    `SELECT s.*,
            b.id AS booking_id,
            b.status AS booking_status,
            CASE
              WHEN s.is_blocked = 1 THEN 'blocked'
              WHEN b.id IS NOT NULL THEN 'booked'
              ELSE 'open'
            END AS reason
       FROM time_slots s
       LEFT JOIN bookings b
         ON b.booking_date = s.slot_date
        AND b.start_time < CASE WHEN s.end_time = '00:00' THEN '24:00' ELSE s.end_time END
        AND CASE WHEN b.end_time = '00:00' THEN '24:00' ELSE b.end_time END > s.start_time
        AND b.status IN ('PENDING','CONFIRMED')
        AND (b.status = 'CONFIRMED' OR b.expires_at IS NULL OR b.expires_at > ?)
      WHERE s.slot_date = ?
      ORDER BY s.start_time`,
    [now, date],
  );

  return rows.map((row) => {
    let reason = row.reason as SlotAvailability['reason'];
    if (reason === 'open' && isPastSlot(date, row.start_time)) reason = 'past';
    return {
      ...row,
      available: reason === 'open',
      reason,
      booking_id: row.booking_id ?? null,
      booking_status: row.booking_status ?? null,
      is_blocked: Number(row.is_blocked),
    };
  });
}

export async function getAvailableSlots(date: string): Promise<SlotAvailability[]> {
  const slots = await getSlotsForDate(date);
  return slots.filter((s) => s.available);
}

export async function getSlotsForRange(from: string, to: string): Promise<SlotAvailability[]> {
  const out: SlotAvailability[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 40) {
    out.push(...(await getSlotsForDate(cursor)));
    cursor = addDaysYmd(cursor, 1);
    guard += 1;
  }
  return out;
}

export async function setSlotBlocked(
  id: string,
  blocked: boolean,
  reason: string | null = null,
): Promise<Slot | null> {
  const db = await getDb();
  const now = nowIso();
  await db.run(
    `UPDATE time_slots SET is_blocked = ?, block_reason = ?, updated_at = ? WHERE id = ?`,
    [blocked ? 1 : 0, blocked ? reason || 'Blocked by admin' : null, now, id],
  );
  return getSlotById(id);
}

export async function addManualSlot(
  date: string,
  start: string,
  end: string,
): Promise<{ ok: boolean; error?: string; slot?: Slot }> {
  const db = await getDb();
  const existing = await db.get('SELECT id FROM time_slots WHERE slot_date = ? AND start_time = ?', [
    date,
    start,
  ]);
  if (existing) return { ok: false, error: 'A slot already exists at this time.' };
  const now = nowIso();
  const id = slotIdFor(date, start);
  await db.run(
    `INSERT INTO time_slots (id, slot_date, start_time, end_time, is_blocked, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, 'manual', ?, ?)
     ON CONFLICT(slot_date, start_time) DO NOTHING`,
    [id, date, start, end, now, now],
  );
  return { ok: true, slot: (await getSlotById(id)) ?? undefined };
}

export async function deleteSlot(id: string): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const slot = await getSlotById(id);
  if (!slot) return { ok: false, error: 'Slot not found.' };
  const active = await db.get(
    `SELECT id FROM bookings WHERE booking_date = ? AND start_time = ? AND status IN ('PENDING','CONFIRMED')`,
    [slot.slot_date, slot.start_time],
  );
  if (active) return { ok: false, error: 'This slot has an active booking and cannot be removed.' };
  await db.run('DELETE FROM time_slots WHERE id = ? AND source = ?', [id, 'manual']);
  return { ok: true };
}

/** True when the exact slot is free (not blocked, no active booking, not past). */
export async function isSlotFree(date: string, startTime: string): Promise<boolean> {
  const slots = await getSlotsForDate(date);
  const slot = slots.find((s) => s.start_time === startTime);
  if (!slot) return false;
  return slot.available;
}
