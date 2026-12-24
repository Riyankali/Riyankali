// ============================================================================
// GULLY TURF GKL - Admin authentication, sessions and activity logging
// ============================================================================
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { getDb } from './db';
import { config } from './config';
import type { AdminUser } from './types';
import { clientIp, nowIso, randomCode, uid } from './utils';

const SESSION_TTL_MS = config.sessionTtlHours * 60 * 60 * 1000;

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(password, hash);
  } catch {
    return false;
  }
}

export async function findAdminByIdentifier(identifier: string): Promise<AdminUser | null> {
  const db = await getDb();
  const term = identifier.trim().toLowerCase();
  return (
    (await db.get<AdminUser>('SELECT * FROM admin_users WHERE lower(username) = ?', [term])) ??
    (await db.get<AdminUser>('SELECT * FROM admin_users WHERE lower(email) = ?', [term])) ??
    null
  );
}

export async function login(
  identifier: string,
  password: string,
  ip: string,
  userAgent: string,
): Promise<{ ok: boolean; error?: string; user?: AdminUser; token?: string }> {
  const user = await findAdminByIdentifier(identifier);
  if (!user || !user.is_active) {
    return { ok: false, error: 'Invalid username or password.' };
  }
  if (!verifyPassword(password, user.password_hash)) {
    await logActivity(user.id, 'LOGIN_FAILED', `Failed login for ${identifier}`, ip);
    return { ok: false, error: 'Invalid username or password.' };
  }
  const token = await createSession(user.id, ip, userAgent);
  await getDb().then((db) =>
    db.run('UPDATE admin_users SET last_login_at = ? WHERE id = ?', [nowIso(), user.id]),
  );
  await logActivity(user.id, 'LOGIN', 'Admin signed in', ip);
  return { ok: true, user, token };
}

export async function createSession(adminUserId: string, ip: string, userAgent: string): Promise<string> {
  const db = await getDb();
  const token = uid('') + uid('');
  const now = nowIso();
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await db.run(
    `INSERT INTO admin_sessions (token, admin_user_id, expires_at, created_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [token, adminUserId, expires, now, ip, userAgent.slice(0, 240)],
  );
  return token;
}

export async function getSessionUser(): Promise<AdminUser | null> {
  const store = cookies();
  const token = store.get(config.sessionCookieName)?.value;
  if (!token) return null;
  const db = await getDb();
  const session = await db.get<{ admin_user_id: string; expires_at: string }>(
    'SELECT admin_user_id, expires_at FROM admin_sessions WHERE token = ?',
    [token],
  );
  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await db.run('DELETE FROM admin_sessions WHERE token = ?', [token]);
    return null;
  }
  const user = await db.get<AdminUser>('SELECT * FROM admin_users WHERE id = ?', [
    session.admin_user_id,
  ]);
  if (!user || !user.is_active) return null;
  return user;
}

export async function destroySession(token?: string | null): Promise<void> {
  const store = cookies();
  const value = token ?? store.get(config.sessionCookieName)?.value;
  if (!value) return;
  const db = await getDb();
  const session = await db.get<{ admin_user_id: string }>(
    'SELECT admin_user_id FROM admin_sessions WHERE token = ?',
    [value],
  );
  if (session) await logActivity(session.admin_user_id, 'LOGOUT', 'Admin signed out', 'session');
  await db.run('DELETE FROM admin_sessions WHERE token = ?', [value]);
  store.delete(config.sessionCookieName);
}

export async function logoutEverywhere(adminUserId: string): Promise<void> {
  const db = await getDb();
  await db.run('DELETE FROM admin_sessions WHERE admin_user_id = ?', [adminUserId]);
}

export async function changePassword(
  adminUserId: string,
  currentPassword: string,
  nextPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  if (nextPassword.length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters.' };
  }
  const db = await getDb();
  const user = await db.get<AdminUser>('SELECT * FROM admin_users WHERE id = ?', [adminUserId]);
  if (!user) return { ok: false, error: 'Admin not found.' };
  if (!verifyPassword(currentPassword, user.password_hash)) {
    return { ok: false, error: 'Current password is incorrect.' };
  }
  await db.run('UPDATE admin_users SET password_hash = ? WHERE id = ?', [
    hashPassword(nextPassword),
    adminUserId,
  ]);
  await logoutEverywhere(adminUserId);
  await logActivity(adminUserId, 'PASSWORD_CHANGED', 'Password updated', 'admin');
  return { ok: true };
}

export async function requestPasswordReset(
  identifier: string,
): Promise<{ ok: boolean; error?: string; devToken?: string }> {
  const user = await findAdminByIdentifier(identifier);
  if (!user) {
    // Do not reveal whether the account exists.
    return { ok: true };
  }
  const db = await getDb();
  const token = uid('reset_') + uid('');
  const expires = new Date(Date.now() + 30 * 60_000).toISOString();
  await db.run(
    `INSERT INTO password_resets (token, admin_user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
    [token, user.id, expires, nowIso()],
  );
  const link = `${config.appUrl}/admin/reset?token=${token}`;
  await logActivity(user.id, 'PASSWORD_RESET_REQUEST', 'Password reset requested', 'system');

  if (config.email.configured) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.email.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.email.from,
          to: user.email ?? `${user.username}@gullyturf.in`,
          subject: 'Gully Turf GKL - Admin password reset',
          text: `Reset your admin password: ${link}\n\nThis link expires in 30 minutes.`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      /* recorded in activity log */
    }
    return { ok: true };
  }

  // Local/dev mode: surface the link so the owner can complete the flow.
  console.log(`[GULLY TURF] Password reset link for ${user.username}: ${link}`);
  return { ok: true, devToken: link };
}

export async function resetPassword(
  token: string,
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!token || password.length < 8) {
    return { ok: false, error: 'Reset link is invalid or the password is too short.' };
  }
  const db = await getDb();
  const row = await db.get<{ admin_user_id: string; expires_at: string; used_at: string | null }>(
    'SELECT * FROM password_resets WHERE token = ?',
    [token],
  );
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, error: 'This reset link is invalid or has expired.' };
  }
  await db.run('UPDATE admin_users SET password_hash = ? WHERE id = ?', [
    hashPassword(password),
    row.admin_user_id,
  ]);
  await db.run("UPDATE password_resets SET used_at = ? WHERE token = ?", [nowIso(), token]);
  await logoutEverywhere(row.admin_user_id);
  await logActivity(row.admin_user_id, 'PASSWORD_RESET_DONE', 'Password reset completed', 'system');
  return { ok: true };
}

export async function logActivity(
  adminUserId: string | null,
  action: string,
  details: string | null,
  ip: string | null,
): Promise<void> {
  const db = await getDb();
  await db.run(
    `INSERT INTO admin_activity_logs (id, admin_user_id, action, details, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [uid('act_'), adminUserId, action, details, ip, nowIso()],
  );
}

export async function listActivity(limit = 100) {
  const db = await getDb();
  return db.all(
    `SELECT a.*, u.username AS username
       FROM admin_activity_logs a
       LEFT JOIN admin_users u ON u.id = a.admin_user_id
      ORDER BY a.created_at DESC LIMIT ?`,
    [Math.min(500, Math.max(1, limit))],
  );
}

export async function cleanupSessions(): Promise<void> {
  const db = await getDb();
  await db.run('DELETE FROM admin_sessions WHERE expires_at < ?', [nowIso()]);
  await db.run('DELETE FROM password_resets WHERE expires_at < ?', [nowIso()]);
}

export function generateVerificationCode(): string {
  return randomCode(6);
}

/** Guard for state-changing requests: same-origin or known preview hosts. */
export function isSafeOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    const host = new URL(origin).host;
    const allowed = [new URL(config.appUrl).host];
    // Same-origin requests are always safe, whatever host the site is
    // reached on (localhost, 127.0.0.1, a LAN IP, a preview URL, ...).
    const selfHost = req.headers.get('host');
    if (selfHost) allowed.push(selfHost);
    const loopback = (value: string) => {
      const name = value.split(':')[0].replace(/^\[|\]$/g, '');
      return name === 'localhost' || name === '127.0.0.1' || name === '::1';
    };
    return (
      allowed.includes(host) ||
      loopback(host) ||
      host.endsWith('.e2b.app') ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.vercel.dev')
    );
  } catch {
    return false;
  }
}

export function requestMeta(req: Request): { ip: string; userAgent: string } {
  return {
    ip: clientIp(req),
    userAgent: (req.headers.get('user-agent') || '').slice(0, 240),
  };
}
