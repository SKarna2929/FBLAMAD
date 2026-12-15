import NetInfo from '@react-native-community/netinfo';
import { create } from 'zustand';

import { getFirebase, isFirebaseConfigured } from '@/config/firebase';
import type { AppUser } from '@/models';
import { newId } from '@/services/ids';
import { DocStore } from './docStore';
import { FirestoreSync } from './firestoreSync';
import { openSqlitePersistence, Persistence } from './sqlitePersistence';

/**
 * Data session: opens the on-device database for the signed-in user and, in cloud mode,
 * starts syncing it with Firestore.
 *
 *   Demo mode   one shared device database plays the role of "the cloud", so several demo
 *               travelers on the same phone can create and join each other's trips — with
 *               zero network (the venue backup plan).
 *   Cloud mode  a per-user SQLite cache + outbox, synced with Firestore.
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
  mode: isFirebaseConfigured ? 'cloud' : 'demo',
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
  sync: FirestoreSync | null;
  stopNet: () => void;
}

let session: Session | null = null;
let opening: Promise<DocStore> | null = null;

export function openSession(user: AppUser): Promise<DocStore> {
  if (session?.uid === user.uid) return Promise.resolve(session.store);
  if (opening) return opening;
  opening = (async () => {
    await closeSession();
    const cloud = isFirebaseConfigured;
    const persistence = await openSqlitePersistence(cloud ? `twg-cache-${safe(user.uid)}.db` : 'twg-demo.db');
    const store = new DocStore();
    store.hydrate(await persistence.load());

    let sync: FirestoreSync | null = null;
    if (cloud) {
      sync = new FirestoreSync(
        getFirebase().db,
        store,
        (q) => persistence.saveQueue(q),
        (s) => useDataStore.setState({ pending: s.pending, lastSyncedAt: s.lastSyncedAt, lastError: s.lastError }),
        newId,
      );
      sync.loadQueue(await persistence.loadQueue());
      store.setHooks({ persist: persistence.write, onLocalWrite: sync.record, isPending: sync.isPending });
      sync.start(user.uid);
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

export function getStore(): DocStore {
  if (!session) throw new Error('No data session — sign in first.');
  return session.store;
}

export function getSync(): FirestoreSync | null {
  return session?.sync ?? null;
}

/** Writes any buffered changes to disk now (before a reset or sign-out). */
export async function flushToDisk(): Promise<void> {
  await session?.persistence.flush();
}

function safe(uid: string): string {
  return uid.replace(/[^A-Za-z0-9_-]/g, '_');
}
