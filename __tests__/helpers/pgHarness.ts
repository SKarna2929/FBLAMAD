import { ChildProcess, fork } from 'child_process';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Real Postgres (PGlite, in a helper process) with just enough of Supabase to run our migration:
 * an `auth` schema with `users` and `auth.uid()`, and the `anon` / `authenticated` roles.
 * `as(uid)` runs SQL exactly as the app would after signing in as that user.
 */
export const A = '00000000-0000-4000-8000-00000000000a';
export const B = '00000000-0000-4000-8000-00000000000b';
export const C = '00000000-0000-4000-8000-00000000000c';

const MIGRATIONS_DIR = join(__dirname, '..', '..', 'supabase', 'migrations');
/** Every migration, in order — the same sequence the live project runs. */
const MIGRATION = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(MIGRATIONS_DIR, f), 'utf8'))
  .join('\n');

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  create table auth.users (id uuid primary key, email varchar(255), created_at timestamptz, last_sign_in_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  insert into auth.users values ('${A}'), ('${B}'), ('${C}');
`;

type Rows = Record<string, unknown>[];

export interface Harness {
  /** Runs one statement as a signed-in user (or anon when uid is null). Rejects on errors. */
  as(uid: string | null, sql: string, params?: unknown[]): Promise<Rows>;
  /** Runs as the database owner (bypasses row level security). */
  admin(sql: string, params?: unknown[]): Promise<Rows>;
  /** Starts again from an empty database with the migration applied. */
  reset(): Promise<void>;
  close(): Promise<void>;
}

export async function pgHarness(): Promise<Harness> {
  const child: ChildProcess = fork(join(__dirname, 'pgWorker.cjs'), [], { execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  let next = 0;
  const waiting = new Map<number, { resolve: (r: Rows) => void; reject: (e: Error) => void }>();
  child.on('message', (m: { id: number; ok: boolean; rows?: Rows; error?: string }) => {
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.ok) w.resolve(m.rows ?? []);
    else w.reject(new Error(m.error));
  });
  child.on('exit', () => {
    for (const w of waiting.values()) w.reject(new Error('database helper stopped'));
    waiting.clear();
  });
  const send = (msg: Record<string, unknown>) =>
    new Promise<Rows>((resolve, reject) => {
      const id = ++next;
      waiting.set(id, { resolve, reject });
      child.send({ ...msg, id });
    });
  const reset = async () => {
    await send({ type: 'open', setup: SUPABASE_STUB + MIGRATION });
  };
  await reset();
  return {
    as: (uid, sql, params = []) => send({ type: 'query', uid, role: uid ? 'authenticated' : 'anon', sql, params }),
    admin: (sql, params = []) => send({ type: 'query', uid: null, role: null, sql, params }),
    reset,
    close: async () => {
      child.kill();
    },
  };
}
