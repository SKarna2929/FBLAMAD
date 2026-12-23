import * as SQLite from 'expo-sqlite';

import type { Doc, SyncOp } from '@/models';

/**
 * SQLite persistence for the DocStore + outbox. This is the offline guarantee: trips open
 * instantly with no signal, and changes made offline survive closing the app until they sync.
 *
 * Schema (migrated with PRAGMA user_version):
 *   docs(path TEXT PRIMARY KEY, data TEXT)      every document, as JSON
 *   kv(key TEXT PRIMARY KEY, value TEXT)        the outbox queue and small device state
 *
 * Writes are coalesced per path and flushed in one transaction a moment later, so seeding
 * hundreds of documents is a single disk write.
 */

const SCHEMA_VERSION = 1;

export interface Persistence {
  load(): Promise<{ path: string; data: Doc }[]>;
  write(path: string, data: Doc | null): void;
  loadQueue(): Promise<SyncOp[]>;
  saveQueue(queue: SyncOp[]): void;
  flush(): Promise<void>;
  wipe(): Promise<void>;
  close(): Promise<void>;
}

export async function openSqlitePersistence(name: string): Promise<Persistence> {
  const db = await SQLite.openDatabaseAsync(name);
  await migrate(db);

  const pending = new Map<string, Doc | null>();
  let queueJson: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let chain: Promise<void> = Promise.resolve();
  let closed = false;

  const flush = (): Promise<void> => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (closed || (pending.size === 0 && queueJson == null)) return chain;
    const docs = [...pending.entries()];
    pending.clear();
    const q = queueJson;
    queueJson = null;
    chain = chain
      .then(() =>
        db.withTransactionAsync(async () => {
          for (const [path, data] of docs) {
            if (data == null) await db.runAsync('DELETE FROM docs WHERE path = ?', path);
            else await db.runAsync('INSERT OR REPLACE INTO docs (path, data) VALUES (?, ?)', path, JSON.stringify(data));
          }
          if (q != null) await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', 'outbox', q);
        }),
      )
      .catch(() => {
        // A failed disk write must never crash the UI; the in-memory store is still correct
        // and the next change re-persists the affected documents.
      });
    return chain;
  };

  const schedule = () => {
    if (!timer) timer = setTimeout(() => void flush(), 120);
  };

  return {
    async load() {
      const rows = await db.getAllAsync<{ path: string; data: string }>('SELECT path, data FROM docs');
      const out: { path: string; data: Doc }[] = [];
      for (const r of rows) {
        try {
          out.push({ path: r.path, data: JSON.parse(r.data) as Doc });
        } catch {
          // Skip a corrupt row rather than refusing to start.
        }
      }
      return out;
    },
    write(path, data) {
      pending.set(path, data);
      schedule();
    },
    async loadQueue() {
      const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', 'outbox');
      if (!row) return [];
      try {
        const parsed = JSON.parse(row.value) as unknown;
        return Array.isArray(parsed) ? (parsed as SyncOp[]) : [];
      } catch {
        return [];
      }
    },
    saveQueue(queue) {
      queueJson = JSON.stringify(queue);
      schedule();
    },
    flush,
    async wipe() {
      pending.clear();
      queueJson = null;
      await chain;
      await db.execAsync('DELETE FROM docs; DELETE FROM kv;');
    },
    async close() {
      await flush();
      closed = true;
      await db.closeAsync().catch(() => undefined);
    },
  };
}

/** Removes a closed database file from the phone. */
export async function deletePersistence(name: string): Promise<void> {
  await SQLite.deleteDatabaseAsync(name);
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    PRAGMA user_version = ${SCHEMA_VERSION};
  `);
}
