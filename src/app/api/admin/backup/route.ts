import { copyFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { checkOrigin, json, requireAdmin } from '@/lib/api';
import { config } from '@/lib/config';
import { logActivity } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Creates a point-in-time backup of the database (SQLite) or returns guidance (Postgres). */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const originError = checkOrigin(req);
  if (originError) return originError;

  if (config.db.driver !== 'sqlite') {
    return json({
      ok: true,
      driver: config.db.driver,
      message:
        'PostgreSQL backup: run `pg_dump $DATABASE_URL > backup.sql` on a schedule (see README).',
    });
  }

  const dir = join(process.cwd(), 'data', 'backups');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = join(dir, `gullyturf-${stamp}.db`);
  copyFileSync(join(process.cwd(), config.db.sqlitePath), target);
  await logActivity(auth.user!.id, 'BACKUP_CREATED', target, null);
  return json({ ok: true, driver: 'sqlite', file: target });
}
