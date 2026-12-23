import type { Doc, SyncOp } from '@/models';
import type { Persistence } from './sqlitePersistence';

/**
 * Web build only (used for quick UI previews in a browser): persists to localStorage instead of
 * SQLite. Metro picks this file automatically for `--web`; phones always use the SQLite version.
 */
export type { Persistence };

export async function openSqlitePersistence(name: string): Promise<Persistence> {
  const key = `twg:${name}`;
  const storage = (globalThis as { localStorage?: Storage }).localStorage;
  const read = (): { docs: Record<string, Doc>; queue: SyncOp[] } => {
    try {
      const raw = storage?.getItem(key);
      return raw ? JSON.parse(raw) : { docs: {}, queue: [] };
    } catch {
      return { docs: {}, queue: [] };
    }
  };
  const state = read();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        storage?.setItem(key, JSON.stringify(state));
      } catch {
        // storage full or unavailable: the in-memory store is still correct
      }
    }, 150);
  };

  const persistence: Persistence = {
    async load() {
      return Object.entries(state.docs).map(([path, data]) => ({ path, data }));
    },
    write(path, data) {
      if (data == null) delete state.docs[path];
      else state.docs[path] = data;
      save();
    },
    async loadQueue() {
      return state.queue;
    },
    saveQueue(queue) {
      state.queue = queue;
      save();
    },
    async flush() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      storage?.setItem(key, JSON.stringify(state));
    },
    async wipe() {
      state.docs = {};
      state.queue = [];
      storage?.removeItem(key);
    },
    async close() {
      await persistence.flush();
    },
  };
  return persistence;
}

export async function deletePersistence(name: string): Promise<void> {
  (globalThis as { localStorage?: Storage }).localStorage?.removeItem(`twg:${name}`);
}
