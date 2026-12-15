import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely';
import pg from 'pg';

import type { DB } from './schema';

/** Who a transaction runs as. Row-level security reads this (see migrations/001_init.sql). */
export type Ctx = { kind: 'user'; userId: string } | { kind: 'system' };

export const asUser = (userId: string): Ctx => ({ kind: 'user', userId });
export const asSystem: Ctx = { kind: 'system' };

export type Trx = Transaction<DB>;

const INT8 = 20;
const DATE = 1082;
const RETRYABLE = new Set(['40001', '40P01']); // serialization failure, deadlock

/**
 * The one way the application talks to PostgreSQL.
 *
 * Every piece of work is a transaction that first declares its context: the application role
 * (so row-level security applies even if the login role owns the tables) and either the acting
 * user or "system" for flows that have no member yet (sign-up, joining by invite code, jobs).
 */
export class Database {
  constructor(
    readonly k: Kysely<DB>,
    private readonly appRole: string | null,
  ) {}

  async tx<T>(ctx: Ctx, fn: (trx: Trx) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.k.transaction().execute(async (trx) => {
          if (this.appRole) await sql`select set_config('role', ${this.appRole}, true)`.execute(trx);
          if (ctx.kind === 'user') {
            await sql`select set_config('app.user_id', ${ctx.userId}, true), set_config('app.system', 'off', true)`.execute(trx);
          } else {
            await sql`select set_config('app.user_id', '', true), set_config('app.system', 'on', true)`.execute(trx);
          }
          return fn(trx);
        });
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (attempt < 3 && code && RETRYABLE.has(code)) continue;
        throw e;
      }
    }
  }

  async ping(): Promise<void> {
    await sql`select 1`.execute(this.k);
  }

  async close(): Promise<void> {
    await this.k.destroy();
  }
}

/** Production: a pg connection pool. */
export function connectPostgres(opts: { connectionString: string; max: number; appRole: string | null; ssl: boolean }): Database {
  pg.types.setTypeParser(INT8, (v) => Number(v));
  pg.types.setTypeParser(DATE, (v) => v);
  const pool = new pg.Pool({
    connectionString: opts.connectionString,
    max: opts.max,
    ssl: opts.ssl ? { rejectUnauthorized: true } : undefined,
    statement_timeout: 5_000,
    idle_in_transaction_session_timeout: 10_000,
    connectionTimeoutMillis: 5_000,
  });
  return new Database(new Kysely<DB>({ dialect: new PostgresDialect({ pool }) }), opts.appRole);
}

/* ───────────────────────────── Embedded PostgreSQL (tests, local dev) ───────────────────────────── */

interface PgliteLike {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[]; affectedRows?: number }>;
  exec(text: string): Promise<{ rows: unknown[]; affectedRows?: number }[]>;
  close(): Promise<void>;
}

/**
 * Runs the same SQL against PGlite (real PostgreSQL compiled to WebAssembly, in-process). PGlite
 * has one connection, so the "pool" hands it out one caller at a time — a transaction keeps it
 * until it commits, exactly like a pool of size 1.
 */
export function connectPglite(db: PgliteLike, appRole: string | null): Database {
  let tail: Promise<void> = Promise.resolve();
  const acquire = (): Promise<() => void> => {
    let release!: () => void;
    const mine = new Promise<void>((r) => (release = r));
    const ready = tail.then(() => release);
    tail = tail.then(() => mine);
    return ready;
  };

  const pool = {
    async connect() {
      const release = await acquire();
      return {
        async query(text: string | { text: string }, params?: readonly unknown[]) {
          const q = typeof text === 'string' ? text : text.text;
          const res = params && params.length > 0 ? await db.query(q, [...params]) : (await db.exec(q)).at(-1) ?? { rows: [] };
          return { command: q.trimStart().split(/\s+/, 1)[0].toUpperCase(), rowCount: res.affectedRows ?? res.rows.length, rows: res.rows };
        },
        release,
      };
    },
    async end() {
      await db.close();
    },
  };
  // Kysely only needs connect/end and a pg-shaped client; PGlite gives the same result shape.
  const dialect = new PostgresDialect({ pool: pool as unknown as pg.Pool });
  return new Database(new Kysely<DB>({ dialect }), appRole);
}

/** Creates an in-memory database with the extensions and number parsing the app expects. */
export async function createPglite(): Promise<PgliteLike> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { citext } = await import('@electric-sql/pglite/contrib/citext');
  const db = new PGlite({ extensions: { citext }, parsers: { [INT8]: (v: string) => Number(v), [DATE]: (v: string) => v } });
  await db.waitReady;
  return db as unknown as PgliteLike;
}
