import type { Doc } from '@/models';
import { shouldApplyRemote } from '@/logic/outbox';
import { isUnder, parentOf } from './paths';

/**
 * DocStore — the app's single source of truth on the device (Repository pattern's storage port).
 *
 * An in-memory map of documents keyed by path, with:
 *   - synchronous reads, so screens render instantly and never show a network spinner;
 *   - per-collection subscriptions (used with React's useSyncExternalStore);
 *   - hooks that let an adapter persist every change (SQLite) and queue local writes for the
 *     cloud (outbox) — the store itself knows nothing about either.
 *
 * Local writes (`set`, `update`, `remove`) go to persistence AND the outbox.
 * Remote writes (`applyRemote`, `dropTree`) go to persistence only, merged last-write-wins.
 * Pure TypeScript: unit-tested without a device.
 */

export interface StoreHooks {
  /** Called for every change (local or remote); `null` = deleted. */
  persist?: (path: string, data: Doc | null) => void;
  /** Called for local changes only — the sync outbox. */
  onLocalWrite?: (path: string, data: Doc | null) => void;
  /** True while a local change to `path` hasn't reached the cloud yet. */
  isPending?: (path: string) => boolean;
}

type Listener = () => void;

export class DocStore {
  private docs = new Map<string, Doc>();
  private children = new Map<string, Set<string>>();
  private listCache = new Map<string, Doc[]>();
  private listeners = new Map<string, Set<Listener>>();
  private anyListeners = new Set<Listener>();
  private batchDepth = 0;
  private dirty = new Set<string>();
  private changeCount = 0;

  constructor(private hooks: StoreHooks = {}) {}

  setHooks(hooks: StoreHooks): void {
    this.hooks = hooks;
  }

  /* ─────────── reads ─────────── */

  get<T extends Doc>(path: string): T | undefined {
    return this.docs.get(path) as T | undefined;
  }

  /** Direct children of a collection. Returns the SAME array until the collection changes. */
  list<T extends Doc>(collection: string): T[] {
    const cached = this.listCache.get(collection);
    if (cached) return cached as T[];
    const paths = this.children.get(collection);
    const out = paths ? [...paths].map((p) => this.docs.get(p)!).filter(Boolean) : [];
    this.listCache.set(collection, out);
    return out as T[];
  }

  paths(prefix?: string): string[] {
    const all = [...this.docs.keys()];
    return prefix ? all.filter((p) => isUnder(p, prefix)) : all;
  }

  /** Increments on every notified change — a cheap snapshot key for derived views. */
  get version(): number {
    return this.changeCount;
  }

  get size(): number {
    return this.docs.size;
  }

  /* ─────────── local writes ─────────── */

  set<T extends Doc>(path: string, data: T): T {
    this.write(path, data);
    this.hooks.persist?.(path, data);
    this.hooks.onLocalWrite?.(path, data);
    return data;
  }

  /** Shallow-merges a patch into an existing document and bumps `updatedAt`. */
  update<T extends Doc>(path: string, patch: Partial<T>, now: number = Date.now()): T | undefined {
    const current = this.docs.get(path) as T | undefined;
    if (!current) return undefined;
    const next = { ...current, ...patch, updatedAt: Math.max(now, current.updatedAt + 1) } as T;
    return this.set(path, next);
  }

  remove(path: string): void {
    if (!this.docs.has(path)) return;
    this.erase(path);
    this.hooks.persist?.(path, null);
    this.hooks.onLocalWrite?.(path, null);
  }

  /** Deletes a document and everything under it (each deletion is synced). */
  removeTree(prefix: string): void {
    this.batch(() => {
      for (const p of this.paths(prefix).sort((a, b) => b.length - a.length)) this.remove(p);
    });
  }

  /* ─────────── remote writes ─────────── */

  /** Merges a document from the cloud. Returns true when it was applied. */
  applyRemote(path: string, data: Doc | null): boolean {
    const local = this.docs.get(path);
    if (!shouldApplyRemote(local, data, this.hooks.isPending?.(path) ?? false)) return false;
    if (data == null) {
      if (!local) return false;
      this.erase(path);
    } else {
      this.write(path, data);
    }
    this.hooks.persist?.(path, data);
    return true;
  }

  /** Forgets a subtree locally without syncing a delete (e.g. you were removed from a trip). */
  dropTree(prefix: string): void {
    this.batch(() => {
      for (const p of this.paths(prefix)) {
        this.erase(p);
        this.hooks.persist?.(p, null);
      }
    });
  }

  /** Loads persisted rows at start-up: no hooks fire. */
  hydrate(rows: { path: string; data: Doc }[]): void {
    this.batch(() => {
      for (const r of rows) this.write(r.path, r.data);
    });
  }

  clear(): void {
    this.batch(() => {
      for (const p of [...this.docs.keys()]) this.erase(p);
    });
  }

  /* ─────────── subscriptions ─────────── */

  subscribe(collection: string, listener: Listener): () => void {
    const set = this.listeners.get(collection) ?? new Set();
    set.add(listener);
    this.listeners.set(collection, set);
    return () => {
      set.delete(listener);
    };
  }

  subscribeAll(listener: Listener): () => void {
    this.anyListeners.add(listener);
    return () => {
      this.anyListeners.delete(listener);
    };
  }

  /** Groups many writes into one notification per collection (seeding, deleting a trip). */
  batch(fn: () => void): void {
    this.batchDepth++;
    try {
      fn();
    } finally {
      this.batchDepth--;
      if (this.batchDepth === 0) this.flush();
    }
  }

  /* ─────────── internals ─────────── */

  private write(path: string, data: Doc): void {
    const coll = parentOf(path);
    this.docs.set(path, data);
    const kids = this.children.get(coll) ?? new Set();
    kids.add(path);
    this.children.set(coll, kids);
    this.touch(coll);
  }

  private erase(path: string): void {
    const coll = parentOf(path);
    this.docs.delete(path);
    this.children.get(coll)?.delete(path);
    this.touch(coll);
  }

  private touch(coll: string): void {
    this.listCache.delete(coll);
    this.dirty.add(coll);
    if (this.batchDepth === 0) this.flush();
  }

  private flush(): void {
    if (this.dirty.size === 0) return;
    const colls = [...this.dirty];
    this.dirty.clear();
    this.changeCount++;
    for (const c of colls) this.listeners.get(c)?.forEach((l) => l());
    this.anyListeners.forEach((l) => l());
  }
}
