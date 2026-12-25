import NetInfo from '@react-native-community/netinfo';
import { create } from 'zustand';

import { getSupabase, isSupabaseConfigured } from '@/config/supabase';
import type { AppUser } from '@/models';
import { newId } from '@/services/ids';
import { cacheNameFor } from './cacheName';
import { DocStore } from './docStore';
import { createSyncBackend } from './supabaseBackend';
import { SupabaseSync, type LoadTraveler } from './supabaseSync';
import { deletePersistence, openSqlitePersistence, Persistence } from './sqlitePersistence';

/**
 * Data session: opens the on-device database for the signed-in user and, in cloud mode,
 * starts syncing it with Supabase.
 *
 *   Demo mode   one shared device database plays the role of "the cloud", so several demo
 *               travelers on the same phone can create and join each other's trips — with
 *               zero network (the venue backup plan).
 *   Cloud mode  a per-user SQLite cache + outbox, synced with Supabase (row level security
 *               on the server decides what each person can read and change).
 */

export interface DataState {
  store: DocStore | null;
  uid: string | null;
  mode: 'demo' | 'cloud';
  ready: boolean;
  online: boolean;
  pending: number;
  lastSyncedAt: number | null;
  lastError: string | null;
}

export const useDataStore = create<DataState>(() => ({
  store: null,
  uid: null,
  mode: isSupabaseConfigured ? 'cloud' : 'demo',
  ready: false,
  online: true,
  pending: 0,
  lastSyncedAt: null,
  lastError: null,
}));

interface Session {
  uid: string;
  store: DocStore;
  persistence: Persistence;
  sync: SupabaseSync | null;
  stopNet: () => void;
}

let session: Session | null = null;
let opening: Promise<DocStore> | null = null;

export function openSession(user: AppUser, loadMe: LoadTraveler | null = null): Promise<DocStore> {
  if (session?.uid === user.uid) return Promise.resolve(session.store);
  if (opening) return opening;
  opening = (async () => {
    await closeSession();
    const cloud = isSupabaseConfigured;
    const persistence = await openSqlitePersistence(cacheNameFor(cloud ? 'cloud' : 'demo', user.uid));
    const store = new DocStore();
    store.hydrate(await persistence.load());

    let sync: SupabaseSync | null = null;
    if (cloud) {
      sync = new SupabaseSync(
        createSyncBackend(getSupabase()),
        store,
        (q) => persistence.saveQueue(q),
        (s) => useDataStore.setState({ pending: s.pending, lastSyncedAt: s.lastSyncedAt, lastError: s.lastError }),
        newId,
      );
      sync.loadQueue(await persistence.loadQueue());
      store.setHooks({ persist: persistence.write, onLocalWrite: sync.record, isPending: sync.isPending });
      sync.start(user.uid, loadMe);
    } else {
      store.setHooks({ persist: persistence.write });
    }

    const stopNet = NetInfo.addEventListener((s) => {
      const online = s.isConnected !== false && s.isInternetReachable !== false;
      const was = useDataStore.getState().online;
      useDataStore.setState({ online });
      if (online && !was) sync?.kick();
    });

    session = { uid: user.uid, store, persistence, sync, stopNet };
    useDataStore.setState({ store, uid: user.uid, ready: true, mode: cloud ? 'cloud' : 'demo' });
    return store;
  })().finally(() => {
    opening = null;
  });
  return opening;
}

export async function closeSession(): Promise<void> {
  const s = session;
  session = null;
  useDataStore.setState({ store: null, uid: null, ready: false, pending: 0 });
  if (!s) return;
  s.stopNet();
  s.sync?.stop();
  await s.persistence.close();
}

/** Account deletion (online mode): forgets this person's database file, outbox included. */
export async function destroySession(): Promise<void> {
  const s = session;
  if (!s) return;
  session = null;
  s.stopNet();
  s.sync?.stop();
  s.store.setHooks({});
  useDataStore.setState({ store: null, uid: null, ready: false, pending: 0 });
  await s.persistence.wipe();
  await s.persistence.close();
  await deletePersistence(cacheNameFor(s.sync ? 'cloud' : 'demo', s.uid));
}

export function getStore(): DocStore {
  if (!session) throw new Error('No data session — sign in first.');
  return session.store;
}

export function getSync(): SupabaseSync | null {
  return session?.sync ?? null;
}

/** Writes any buffered changes to disk now (before a reset or sign-out). */
export async function flushToDisk(): Promise<void> {
  await session?.persistence.flush();
}
