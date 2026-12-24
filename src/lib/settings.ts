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
