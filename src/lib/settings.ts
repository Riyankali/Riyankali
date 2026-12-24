// ============================================================================
// GULLY TURF GKL - Settings store (turf_settings key/value)
// ============================================================================
import { getDb } from './db';
import { DEFAULT_SETTINGS } from './db/schema';
import { config } from './config';
import type { Settings } from './types';
import { safeJson, nowIso } from './utils';

const SETTING_KEYS = [
  'pricing',
  'timing',
  'booking',
  'owner',
  'business',
  'payment',
  'notifications',
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

let cache: { settings: Settings; at: number } | null = null;
const CACHE_TTL_MS = 1500;

function defaults(): Settings {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as Settings;
}

export async function getSettings(force = false): Promise<Settings> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.settings;
  const db = await getDb();
  const rows = await db.all<{ key: string; value: string | null }>(
    'SELECT key, value FROM turf_settings',
  );
  const settings = defaults();
  for (const row of rows) {
    const parsed = safeJson<Record<string, unknown>>(row.value, {});
    if (row.key in settings) {
      Object.assign(settings[row.key as SettingKey], parsed);
    }
  }
  cache = { settings, at: Date.now() };
  return settings;
}

export function invalidateSettingsCache(): void {
  cache = null;
}

export async function updateSetting(
  key: SettingKey,
  value: unknown,
  updatedBy: string | null = null,
): Promise<void> {
  const db = await getDb();
  const current = await getSettings(true);
  const merged = { ...current[key], ...(value as Record<string, unknown>) };
  await db.run(
    `UPDATE turf_settings SET value = ?, updated_at = ?, updated_by = ? WHERE key = ?`,
    [JSON.stringify(merged), nowIso(), updatedBy, key],
  );
  invalidateSettingsCache();
}

export async function updateBusinessInfo(
  value: Partial<Settings['business']>,
  updatedBy: string | null,
): Promise<Settings['business']> {
  const current = await getSettings(true);
  const merged = { ...current.business, ...value };
  await updateSetting('business', merged, updatedBy);
  return merged;
}

export async function setOwnerWhatsApp(
  number: string,
  updatedBy: string | null,
): Promise<void> {
  await updateSetting('owner', { whatsapp_number: number }, updatedBy);
}

export async function getSettingRow(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.get<{ value: string | null }>('SELECT value FROM turf_settings WHERE key = ?', [
    key,
  ]);
  return row?.value ?? null;
}

export async function setSettingRow(
  key: string,
  value: unknown,
  updatedBy: string | null = null,
): Promise<void> {
  const db = await getDb();
  await db.run(
    `INSERT INTO turf_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    [key, JSON.stringify(value), nowIso(), updatedBy],
  );
  invalidateSettingsCache();
}

export async function getOwnerNumber(): Promise<string> {
  const settings = await getSettings();
  return settings.owner.whatsapp_number || config.ownerWhatsappNumber;
}

// ------------------------------------------------------------ WhatsApp ------

export interface WhatsappRuntime {
  provider: 'meta' | 'local' | 'auto';
  mode: 'meta' | 'local';
  accessToken: string;
  phoneNumberId: string;
  appSecret: string;
  verifyToken: string;
  apiVersion: string;
  configured: boolean;
  fromDatabase: boolean;
}

let waCache: { value: WhatsappRuntime; at: number } | null = null;

/** Effective WhatsApp credentials: admin-saved values win over env vars. */
export async function getWhatsappRuntime(force = false): Promise<WhatsappRuntime> {
  if (!force && waCache && Date.now() - waCache.at < CACHE_TTL_MS) return waCache.value;
  const [token, phoneId, secret, providerRaw] = await Promise.all([
    getSettingRow('whatsapp_access_token'),
    getSettingRow('whatsapp_phone_number_id'),
    getSettingRow('whatsapp_app_secret'),
    getSettingRow('whatsapp_provider'),
  ]);
  // turf_settings stores JSON, so unwrap the stored values safely.
  const storedToken = safeJson<string | null>(token, null);
  const storedPhoneId = safeJson<string | null>(phoneId, null);
  const storedSecret = safeJson<string | null>(secret, null);
  const storedProvider = safeJson<string | null>(providerRaw, null);
  const accessToken = (storedToken ?? '').trim() || config.whatsapp.accessToken;
  const phoneNumberId = (storedPhoneId ?? '').trim() || config.whatsapp.phoneNumberId;
  const appSecret = (storedSecret ?? '').trim() || config.whatsapp.appSecret;
  const requested = ((storedProvider ?? '').trim() || config.whatsapp.provider).toLowerCase();
  const provider: 'meta' | 'local' | 'auto' =
    requested === 'meta' || requested === 'local' || requested === 'auto'
      ? requested
      : 'auto';
  const configured = Boolean(accessToken && phoneNumberId);
  const mode: 'meta' | 'local' =
    provider === 'meta' ? 'meta' : provider === 'local' ? 'local' : configured ? 'meta' : 'local';
  const value: WhatsappRuntime = {
    provider,
    mode,
    accessToken,
    phoneNumberId,
    appSecret,
    verifyToken: config.whatsapp.verifyToken,
    apiVersion: config.whatsapp.apiVersion,
    configured,
    fromDatabase: Boolean(storedToken || storedPhoneId || storedSecret || storedProvider),
  };
  waCache = { value, at: Date.now() };
  return value;
}

export function invalidateWhatsappCache(): void {
  waCache = null;
}

export async function deleteSettingRow(key: string): Promise<void> {
  const db = await getDb();
  await db.run('DELETE FROM turf_settings WHERE key = ?', [key]);
  invalidateSettingsCache();
}

/** Store (or clear, when the value is empty) WhatsApp API credentials. */
export async function saveWhatsappCredentials(
  input: { accessToken?: string; phoneNumberId?: string; appSecret?: string; provider?: string },
  updatedBy: string | null = null,
): Promise<void> {
  const entries: Array<[string, string | undefined]> = [
    ['whatsapp_access_token', input.accessToken],
    ['whatsapp_phone_number_id', input.phoneNumberId],
    ['whatsapp_app_secret', input.appSecret],
    ['whatsapp_provider', input.provider],
  ];
  for (const [key, raw] of entries) {
    const value = (raw ?? '').trim();
    if (!value) await deleteSettingRow(key);
    else await setSettingRow(key, value, updatedBy);
  }
  waCache = null;
}
