// ============================================================================
// GULLY TURF GKL - Database access layer
// Supports SQLite (local, zero-config) and PostgreSQL / Supabase (production)
// through one dialect-neutral API. All application SQL uses `?` placeholders.
// ============================================================================
import { config } from '../config';
import { applySchema } from './schema';

export interface RunResult {
  changes: number;
  lastInsertRowid?: string | number | bigint;
}

export interface Db {
  dialect: 'sqlite' | 'postgres';
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  withTransaction<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}

// ------------------------------------------------------------ value helpers -

function normalizeSqliteParam(value: unknown): null | number | bigint | string | Uint8Array {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'number') return Number.isInteger(value) ? value : value;
  return String(value);
}

function normalizePgParam(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null) return JSON.stringify(value);
  return value;
}

/** Convert `?` placeholders (outside of quoted strings) to `$1, $2, ...` for pg. */
export function toPgPlaceholders(sql: string): string {
  let out = '';
  let i = 0;
  let n = 0;
  let quote: string | null = null;
  while (i < sql.length) {
    const ch = sql[i];
    if (quote) {
      out += ch;
      if (ch === quote) {
        if (sql[i + 1] === quote) {
          out += sql[i + 1];
          i += 2;
          continue;
        }
        quote = null;
      }
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '?') {
      n += 1;
      out += '$' + n;
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

// ------------------------------------------------------------------ sqlite ---

class SqliteDb implements Db {
  dialect = 'sqlite' as const;
  private conn: import('node:sqlite').DatabaseSync;
  private depth = 0;

  constructor(conn: import('node:sqlite').DatabaseSync) {
    this.conn = conn;
  }

  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const stmt = this.conn.prepare(sql);
    return stmt.all(...params.map(normalizeSqliteParam)) as T[];
  }

  async get<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    const stmt = this.conn.prepare(sql);
    return stmt.get(...params.map(normalizeSqliteParam)) as T | undefined;
  }

  async run(sql: string, params: unknown[] = []): Promise<RunResult> {
    const stmt = this.conn.prepare(sql);
    const res = stmt.run(...params.map(normalizeSqliteParam));
    return {
      changes: Number(res.changes),
      lastInsertRowid: res.lastInsertRowid,
    };
  }

  async exec(sql: string): Promise<void> {
    this.conn.exec(sql);
  }

  close(): void {
    this.conn.close();
  }

  async withTransaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    const name = `sp_${this.depth}`;
    if (this.depth === 0) {
      this.conn.exec('BEGIN IMMEDIATE');
    } else {
      this.conn.exec(`SAVEPOINT ${name}`);
    }
    this.depth += 1;
    try {
      const result = await fn(this);
      this.depth -= 1;
      if (this.depth === 0) this.conn.exec('COMMIT');
      else this.conn.exec(`RELEASE ${name}`);
      return result;
    } catch (err) {
      this.depth -= 1;
      if (this.depth === 0) this.conn.exec('ROLLBACK');
      else {
        try {
          this.conn.exec(`ROLLBACK TO ${name}`);
          this.conn.exec(`RELEASE ${name}`);
        } catch {
          /* ignore */
        }
      }
      throw err;
    }
  }
}

// --------------------------------------------------------------- postgres ---

class PgDb implements Db {
  dialect = 'postgres' as const;
  private pool: import('pg').Pool;
  private depth = 0;

  constructor(pool: import('pg').Pool) {
    this.pool = pool;
  }

  private async query(sql: string, params: unknown[] = []) {
    return this.pool.query(toPgPlaceholders(sql), params.map(normalizePgParam));
  }

  async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.query(sql, params);
    return res.rows as T[];
  }

  async get<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    const res = await this.query(sql, params);
    return (res.rows[0] as T) ?? undefined;
  }

  async run(sql: string, params: unknown[] = []): Promise<RunResult> {
    const res = await this.query(sql, params);
    return { changes: Number(res.rowCount ?? 0) };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async withTransaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const name = `sp_${this.depth}`;
    try {
      if (this.depth === 0) await client.query('BEGIN');
      else await client.query(`SAVEPOINT ${name}`);
      this.depth += 1;
      const bound: Db = {
        dialect: 'postgres',
        all: async <R,>(sql: string, params: unknown[] = []) => {
          const res = await client.query(toPgPlaceholders(sql), params.map(normalizePgParam));
          return res.rows as R[];
        },
        get: async <R,>(sql: string, params: unknown[] = []) => {
          const res = await client.query(toPgPlaceholders(sql), params.map(normalizePgParam));
          return (res.rows[0] as R) ?? undefined;
        },
        run: async (sql: string, params: unknown[] = []) => {
          const res = await client.query(toPgPlaceholders(sql), params.map(normalizePgParam));
          return { changes: Number(res.rowCount ?? 0) };
        },
        exec: async (sql: string) => {
          await client.query(sql);
        },
        withTransaction: async <R,>(inner: (d: Db) => Promise<R>) => inner(bound),
      };
      const result = await fn(bound);
      this.depth -= 1;
      if (this.depth === 0) await client.query('COMMIT');
      else await client.query(`RELEASE ${name}`);
      return result;
    } catch (err) {
      this.depth -= 1;
      try {
        if (this.depth === 0) await client.query('ROLLBACK');
        else {
          await client.query(`ROLLBACK TO ${name}`);
          await client.query(`RELEASE ${name}`);
        }
      } catch {
        /* ignore */
      }
      throw err;
    } finally {
      client.release();
    }
  }
}

// -------------------------------------------------------------- singleton ---

const globalStore = globalThis as unknown as { __gullyDb?: Db; __gullyInit?: Promise<void> };

async function createDb(): Promise<Db> {
  if (config.db.driver === 'postgres') {
    if (!config.db.url) throw new Error('DATABASE_URL is required when DATABASE_DRIVER=postgres');
    const { Pool } = await import('pg');
    const pool = new Pool({
      connectionString: config.db.url,
      max: 8,
      idleTimeoutMillis: 30_000,
      ssl: config.db.url.includes('supabase.co') ? { rejectUnauthorized: false } : undefined,
    });
    const db = new PgDb(pool);
    await applySchema(db);
    return db;
  }

  const path = config.db.sqlitePath;
  const fs = await import('fs');
  const pathMod = await import('path');
  fs.mkdirSync(pathMod.dirname(path), { recursive: true });
  const { DatabaseSync } = await import('node:sqlite');
  const conn = new DatabaseSync(path, { timeout: 15_000 });
  conn.exec('PRAGMA journal_mode = WAL');
  conn.exec('PRAGMA foreign_keys = ON');
  conn.exec('PRAGMA busy_timeout = 15000');
  const db = new SqliteDb(conn);
  await applySchema(db);
  return db;
}

export async function getDb(): Promise<Db> {
  if (globalStore.__gullyDb) return globalStore.__gullyDb;
  if (!globalStore.__gullyInit) {
    globalStore.__gullyInit = createDb()
      .then((db) => {
        globalStore.__gullyDb = db;
      })
      .catch((err) => {
        globalStore.__gullyInit = undefined;
        throw err;
      });
  }
  await globalStore.__gullyInit;
  return globalStore.__gullyDb!;
}

export async function closeDb(): Promise<void> {
  const db = globalStore.__gullyDb;
  if (!db) return;
  if (db instanceof SqliteDb) {
    db.close();
  } else if (db instanceof PgDb) {
    await db.close();
  }
  globalStore.__gullyDb = undefined;
  globalStore.__gullyInit = undefined;
}
