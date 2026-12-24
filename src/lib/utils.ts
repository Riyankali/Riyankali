// ============================================================================
// GULLY TURF GKL - Shared helpers (safe for client + server)
// ============================================================================
// This module must stay free of Node built-ins: it is imported by client
// components, and pulling `crypto` into the browser bundle adds a large
// polyfill for functions the browser never calls.
export const TZ = 'Asia/Kolkata';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

function randomHex(bytes: number): string {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const arr = new Uint8Array(bytes);
    c.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let out = '';
  for (let i = 0; i < bytes * 2; i++) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}

export function uid(prefix = ''): string {
  return prefix + randomHex(9);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function randomCode(len = 6): string {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const arr = new Uint8Array(len);
    c.getRandomValues(arr);
    return Array.from(arr, (b) => String(b % 10)).join('');
  }
  return String(Math.floor(Math.random() * Math.pow(10, len))).padStart(len, '0');
}

// ---------------------------------------------------------------- dates ----

export function istParts(d = new Date()): { ymd: string; hhmm: string; iso: string } {
  const ymd = d.toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD
  const hhmm = d.toLocaleTimeString('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return { ymd, hhmm, iso: d.toISOString() };
}

export function todayYmd(): string {
  return istParts().ymd;
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function isValidYmd(ymd: unknown): ymd is string {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
  );
}

export function formatDateLabel(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateLong(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// ---------------------------------------------------------------- times ----

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(mins: number): string {
  const m = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function isValidTime(hhmm: unknown): hhmm is string {
  return typeof hhmm === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm);
}

/** Add `hours` to a HH:MM time, wrapping at midnight (24:00 is rendered 00:00). */
export function addHoursToTime(hhmm: string, hours: number): string {
  return minutesToTime(timeToMinutes(hhmm) + Math.round(hours * 60));
}

export function formatTime12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function timeRangeLabel(start: string, end: string): string {
  return `${formatTime12(start)} – ${formatTime12(end)}`;
}

/** True when `start` falls inside the half-open window [from, to). to may be 00:00 (midnight). */
export function timeInRange(start: string, from: string, to: string): boolean {
  const s = timeToMinutes(start);
  const f = timeToMinutes(from);
  const t = timeToMinutes(to);
  if (t === 0) return s >= f; // window runs to midnight
  if (f <= t) return s >= f && s < t;
  return s >= f || s < t;
}

export function isPastSlot(ymd: string, hhmm: string, now = new Date()): boolean {
  const { ymd: today, hhmm: nowHm } = istParts(now);
  if (ymd < today) return true;
  if (ymd > today) return false;
  return timeToMinutes(hhmm) <= timeToMinutes(nowHm);
}

// -------------------------------------------------------------- numbers ----

export function inr(amount: number): string {
  return '₹' + Number(amount || 0).toLocaleString('en-IN');
}

export function digitsOnly(value: string): string {
  return (value || '').replace(/\D/g, '');
}

/** Normalise an Indian mobile number to a 10-digit local number. */
export function normalizeMobile(raw: string): string | null {
  let d = digitsOnly(raw);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return d;
}

export function normalizeWhatsappNumber(raw: string): string {
  let d = digitsOnly(raw);
  if (d.length === 10 && /^[6-9]/.test(d)) d = '91' + d;
  return d;
}

/** Human-friendly display for a stored phone/WhatsApp number. */
export function formatPhoneDisplay(raw: string): string {
  const d = digitsOnly(raw);
  if (/^[6-9]\d{9}$/.test(d)) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  if (/^91[6-9]\d{9}$/.test(d)) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return d ? `+${d}` : 'Not set';
}

export function maskMobile(raw: string): string {
  const d = digitsOnly(raw);
  if (d.length < 6) return d;
  return d.slice(0, 2) + '*****' + d.slice(-3);
}

// ------------------------------------------------------------------ misc ---

export function truncate(value: string, len: number): string {
  return value.length > len ? value.slice(0, len) : value;
}

export function safeJson<T = unknown>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function jsonText(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function parseCsvCell(value: unknown): string {
  const s = value == null ? '' : String(value);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
