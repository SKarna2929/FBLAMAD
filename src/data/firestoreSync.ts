import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';

import type { Doc, SyncOp } from '@/models';
import { enqueue, hasPending, markFailed, markSent, nextDue } from '@/logic/outbox';
import type { DocStore } from './docStore';
import { paths, TRIP_COLLECTIONS } from './paths';

/**
 * Firestore ⇄ device sync (cloud mode only).
 *
 *   down: snapshot listeners on "my trips" and each trip's sub-collections → store.applyRemote
 *         (last-write-wins; never overwrites a change that's still waiting to upload)
 *   up:   every local write lands in the outbox (persisted in SQLite) and is sent in order;
 *         a document is removed from the outbox only after the server acknowledged it, so
 *         closing the app offline loses nothing.
 */

export interface SyncStatus {
  pending: number;
  lastSyncedAt: number | null;
  lastError: string | null;
}

export class FirestoreSync {
  private queue: SyncOp[] = [];
  private inFlight: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tripsUnsub: Unsubscribe | null = null;
  private tripUnsubs = new Map<string, Unsubscribe[]>();
  private stopped = false;
  private lastSyncedAt: number | null = null;
  private lastError: string | null = null;

  constructor(
    private db: Firestore,
    private store: DocStore,
    private saveQueue: (q: SyncOp[]) => void,
    private onStatus: (s: SyncStatus) => void,
    private newId: () => string,
  ) {}

  /* ─────────── outbox ─────────── */

  loadQueue(queue: SyncOp[]): void {
    this.queue = queue;
    this.emit();
  }

  isPending = (path: string): boolean => hasPending(this.queue, path);

  /** StoreHooks.onLocalWrite */
  record = (path: string, data: Doc | null): void => {
    const now = Date.now();
    this.queue = enqueue(this.queue, { id: this.newId(), path, op: data ? 'set' : 'delete', data, createdAt: now }, this.inFlight);
    this.saveQueue(this.queue);
    this.emit();
    this.pump(0);
  };

  /** Network came back: retry everything now. */
  kick(): void {
    this.queue = this.queue.map((q) => ({ ...q, nextAttemptAt: 0 }));
    this.pump(0);
  }

  private pump(delay: number): void {
    if (this.stopped || this.inFlight) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sendNext(), delay);
  }

  private async sendNext(): Promise<void> {
    this.timer = null;
    if (this.stopped || this.inFlight) return;
    const now = Date.now();
    const op = nextDue(this.queue, now);
    if (!op) {
      const soonest = Math.min(...this.queue.map((q) => q.nextAttemptAt));
      if (Number.isFinite(soonest)) this.pump(Math.max(250, soonest - now));
      return;
    }
    this.inFlight = op.id;
    try {
      const ref = doc(this.db, op.path);
      if (op.op === 'delete') await deleteDoc(ref);
      else await setDoc(ref, toRemote(op.data!));
      this.queue = markSent(this.queue, op.id);
      this.lastSyncedAt = Date.now();
      this.lastError = null;
    } catch (e) {
      this.queue = markFailed(this.queue, op.id, Date.now());
      this.lastError = (e as { code?: string })?.code ?? 'sync-failed';
      // Permission errors will never succeed: drop the op so it can't block the queue forever.
      if (this.lastError === 'permission-denied') this.queue = markSent(this.queue, op.id);
    } finally {
      this.inFlight = null;
      this.saveQueue(this.queue);
      this.emit();
      if (this.queue.length > 0) this.pump(0);
    }
  }

  private emit(): void {
    this.onStatus({ pending: this.queue.length, lastSyncedAt: this.lastSyncedAt, lastError: this.lastError });
  }

  /* ─────────── listeners ─────────── */

  start(uid: string): void {
    this.stopped = false;
    const q = query(collection(this.db, paths.trips), where('memberUids', 'array-contains', uid));
    this.tripsUnsub = onSnapshot(
      q,
      (snap) => {
        this.store.batch(() => {
          for (const change of snap.docChanges()) {
            const id = change.doc.id;
            const path = paths.trip(id);
            if (change.type === 'removed') {
              this.unwatchTrip(id);
              if (!this.isPending(path)) this.store.dropTree(path);
            } else {
              this.store.applyRemote(path, toLocal(id, change.doc.data()));
              this.watchTrip(id);
            }
          }
        });
        this.lastSyncedAt = Date.now();
        this.emit();
      },
      (e) => {
        this.lastError = e.code;
        this.emit();
      },
    );
    this.pump(0);
  }

  private watchTrip(tripId: string): void {
    if (this.tripUnsubs.has(tripId)) return;
    const unsubs = TRIP_COLLECTIONS.map((c) =>
      onSnapshot(
        collection(this.db, paths.coll(tripId, c)),
        (snap) => {
          this.store.batch(() => {
            for (const change of snap.docChanges()) {
              const path = paths.doc(tripId, c, change.doc.id);
              this.store.applyRemote(path, change.type === 'removed' ? null : toLocal(change.doc.id, change.doc.data()));
            }
          });
        },
        () => undefined,
      ),
    );
    this.tripUnsubs.set(tripId, unsubs);
  }

  private unwatchTrip(tripId: string): void {
    this.tripUnsubs.get(tripId)?.forEach((u) => u());
    this.tripUnsubs.delete(tripId);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.tripsUnsub?.();
    for (const id of [...this.tripUnsubs.keys()]) this.unwatchTrip(id);
  }

  /* ─────────── online-only operations ─────────── */

  /**
   * Joining needs the server: you can't read a trip before you're a member. The invite code
   * document reveals the trip id; security rules let a signed-in user add ONLY themselves.
   */
  async joinByCode(code: string, member: Doc & { uid: string }): Promise<string | null> {
    const invite = await getDoc(doc(this.db, paths.invite(code)));
    if (!invite.exists()) return null;
    const tripId = String(invite.data().tripId);
    await setDoc(doc(this.db, paths.doc(tripId, 'members', member.uid)), toRemote(member));
    await updateDoc(doc(this.db, paths.trip(tripId)), { memberUids: arrayUnion(member.uid), updatedAt: Date.now() });
    return tripId;
  }

  /** Read-modify-write on the server (comfort zone minimum). Throws when offline. */
  async transact<T extends Doc>(path: string, fn: (current: T | null) => T | null): Promise<T | null> {
    return runTransaction(this.db, async (tx) => {
      const ref = doc(this.db, path);
      const snap = await tx.get(ref);
      const next = fn(snap.exists() ? (toLocal(snap.id, snap.data()) as T) : null);
      if (next) tx.set(ref, toRemote(next));
      return next;
    });
  }
}

/** Firestore rejects `undefined`; TTL needs a real Timestamp in `expireAt`. */
export function toRemote(data: Doc): Record<string, unknown> {
  const clean = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
  if (typeof clean.expireAtMs === 'number') clean.expireAt = Timestamp.fromMillis(clean.expireAtMs);
  return clean;
}

function toLocal(id: string, data: Record<string, unknown>): Doc {
  const out: Record<string, unknown> = { ...data, id };
  for (const [k, v] of Object.entries(out)) {
    if (v instanceof Timestamp) out[k] = k === 'expireAt' ? undefined : v.toMillis();
  }
  delete out.expireAt;
  if (typeof out.updatedAt !== 'number') out.updatedAt = 0;
  return out as unknown as Doc;
}
