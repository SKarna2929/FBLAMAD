import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import type { Doc } from '@/models';
import { parentOf } from './paths';
import { useDataStore } from './session';

const EMPTY: never[] = [];
const noop = () => () => undefined;

/** Live list of a collection's documents. Re-renders only when that collection changes. */
export function useCollection<T extends Doc>(collection: string | null): T[] {
  const store = useDataStore((s) => s.store);
  const subscribe = useCallback(
    (cb: () => void) => (store && collection ? store.subscribe(collection, cb) : noop()),
    [store, collection],
  );
  const snapshot = useCallback(() => (store && collection ? store.list<T>(collection) : (EMPTY as T[])), [store, collection]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Live single document (undefined while missing). */
export function useDoc<T extends Doc>(path: string | null): T | undefined {
  const store = useDataStore((s) => s.store);
  const subscribe = useCallback(
    (cb: () => void) => (store && path ? store.subscribe(parentOf(path), cb) : noop()),
    [store, path],
  );
  const snapshot = useCallback(() => (store && path ? store.get<T>(path) : undefined), [store, path]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** A clock that ticks (for countdowns and "today"). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
