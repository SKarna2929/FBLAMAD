import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';

import type { Database } from './database';

export const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL('../../migrations', import.meta.url));

/**
 * Applies every .sql file in migrations/ that has not run yet, in name order, each inside its
 * own transaction. Safe to run on every deploy and from several instances at once (the advisory
 * lock makes the others wait).
 */
export async function migrate(db: Database, dir: string = MIGRATIONS_DIR): Promise<string[]> {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const applied: string[] = [];
  for (const file of files) {
    const ran = await db.k.transaction().execute(async (trx) => {
      await sql`select pg_advisory_xact_lock(7461001)`.execute(trx);
      const exists = await sql<{ present: boolean }>`select to_regclass('public.schema_migrations') is not null as present`.execute(trx);
      if (exists.rows[0]?.present) {
        const done = await sql`select 1 from schema_migrations where name = ${file}`.execute(trx);
        if (done.rows.length > 0) return false;
      }
      await sql.raw(readFileSync(join(dir, file), 'utf8')).execute(trx);
      await sql`insert into schema_migrations (name) values (${file})`.execute(trx);
      return true;
    });
    if (ran) applied.push(file);
  }
  return applied;
}
