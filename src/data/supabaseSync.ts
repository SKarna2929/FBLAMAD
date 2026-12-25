import type { Doc, Invite, Member, SyncOp, Trip, TravelerProfile } from '@/models';
import { enqueue, hasPending, markFailed, markSent, nextAttemptTime, nextDue } from '@/logic/outbox';
import type { DocStore } from './docStore';
import { paths } from './paths';
import { fromRow, refFor, RowRef, toRow } from './supabaseRows';

/**
 * Supabase ⇄ device sync (online mode only).
 *
 *   down: on start, load my trips and everything in them (dropping trips I'm no longer on), then
 *         follow live changes. Row level security means the server only ever sends my trips.
 *         A full refresh also runs when the connection comes back and every two minutes, which
 *         catches being removed from a trip (that change is, by design, not sent to you live).
 *   up:   every local write lands in the outbox (persisted on the phone) and is sent in order;
 *         it leaves the outbox only after the server accepted it, so closing the app offline
 *         loses nothing. A change the server refuses (not allowed / invalid) is dropped so it
 *         can't block everything behind it; a network failure is retried with backoff.
 */

type Row = Record<string, unknown>;

export interface RemoteChange {
  table: 'trips' | 'trip_docs';
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  /** The new row; for DELETE only the primary key columns. */
  row: Row;
}

/** The few server calls sync needs. `supabaseBackend.ts` implements it with supabase-js. */
export interface SyncBackend {
  upsert(ref: RowRef, row: Row): Promise<void>;
  remove(ref: RowRef): Promise<void>;
  fetchTrips(): Promise<Row[]>;
  fetchTripDocs(tripIds: string[]): Promise<Row[]>;
  /** The people I've blocked. */
  fetchBlocks(): Promise<Row[]>;
  getRow(ref: RowRef): Promise<Row | null>;
  /** Writes only if the row's updated_at still equals `expectedUpdatedAt`. */
  updateIf(ref: RowRef, row: Row, expectedUpdatedAt: number): Promise<boolean>;
  /** Writes only if the row doesn't exist yet. */
  insertIfAbsent(ref: RowRef, row: Row): Promise<boolean>;
  joinTrip(code: string, member: Doc): Promise<string | null>;
  subscribe(onChange: (c: RemoteChange) => void, onReconnect?: () => void): () => void;
}

export interface SyncStatus {
  pending: number;
  lastSyncedAt: number | null;
  lastError: string | null;
}

/** What a member entry shows about the signed-in person. */
export type Traveler = Pick<TravelerProfile, 'displayName' | 'avatar'>;
/** Loads it; asked only when a member entry has to be put back. */
export type LoadTraveler = () => Promise<Traveler | null>;

const REFRESH_EVERY_MS = 120_000;
const TRANSACT_TRIES = 4;

/** Postgres/PostgREST errors that will never succeed on retry (refused or invalid). */
export function isPermanentError(e: unknown): boolean {
  const code = String((e as { code?: unknown })?.code ?? '');
  return /^(22|23|42)/.test(code) || /^PGRST[12]/.test(code);
}

export class SupabaseSync {
  private queue: SyncOp[] = [];
  private inFlight: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private unsubscribe: (() => void) | null = null;
  private stopped = true;
  private uid: string | null = null;
  private loadMe: LoadTraveler | null = null;
  /** Trips whose invite code was already checked since the app opened. */
  private invitesChecked = new Set<string>();
  private trips = new Set<string>();
  private refreshing: Promise<void> | null = null;
  /** Paths uploaded since the running catch-up read the server: its list is older than them. */
  private sentSinceRead = new Set<string>();
  private lastSyncedAt: number | null = null;
  private lastError: string | null = null;

  constructor(
    private backend: SyncBackend,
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
    if (!refFor(path)) return; // device-only documents never leave the phone
    this.queue = enqueue(this.queue, { id: this.newId(), path, op: data ? 'set' : 'delete', data, createdAt: Date.now() }, this.inFlight);
    this.saveQueue(this.queue);
    this.emit();
    this.pump(0);
  };

  /** Network came back: retry everything now and catch up. */
  kick(): void {
    this.queue = this.queue.map((q) => ({ ...q, nextAttemptAt: 0 }));
    this.pump(0);
    void this.refresh();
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
      const soonest = nextAttemptTime(this.queue);
      if (soonest != null) this.pump(Math.max(250, soonest - now));
      return;
    }
    this.inFlight = op.id;
    try {
      const ref = refFor(op.path);
      if (ref) {
        if (op.op === 'delete') await this.backend.remove(ref);
        else await this.backend.upsert(ref, toRow(ref, op.data!));
      }
      this.queue = markSent(this.queue, op.id);
      if (this.refreshing) this.sentSinceRead.add(op.path);
      this.lastSyncedAt = Date.now();
      this.lastError = null;
    } catch (e) {
      if (isPermanentError(e)) {
        this.queue = markSent(this.queue, op.id);
        this.lastError = 'refused';
      } else {
        this.queue = markFailed(this.queue, op.id, Date.now());
        this.lastError = 'offline';
      }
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

  /* ─────────── download ─────────── */

  start(uid: string, loadMe: LoadTraveler | null = null): void {
    this.stopped = false;
    this.uid = uid;
    this.loadMe = loadMe;
    this.unsubscribe = this.backend.subscribe(this.onRemote, () => void this.refresh());
    this.refreshTimer = setInterval(() => void this.refresh(), REFRESH_EVERY_MS);
    void this.refresh();
    this.pump(0);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.timer = null;
    this.refreshTimer = null;
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  /** Full catch-up: my trips, everything in them, and nothing I'm no longer allowed to see. */
  refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.sentSinceRead = new Set();
    this.refreshing = (async () => {
      try {
        const rows = await this.backend.fetchTrips();
        if (this.stopped) return;
        const ids = rows.map((r) => String(r.id));
        this.store.batch(() => {
          for (const r of rows) {
            const { path, data } = fromRow('trips', r);
            this.store.applyRemote(path, data);
          }
          for (const t of this.store.list<Doc>(paths.trips)) {
            const path = paths.trip(t.id);
            if (!ids.includes(t.id) && !this.keepsLocal(path)) this.store.dropTree(path);
          }
        });
        this.trips = new Set(ids);
        await this.loadBlocks(); // before messages and posts, so hidden ones never flash up
        await this.loadDocs(ids, true);
        await this.repair(ids);
        this.lastSyncedAt = Date.now();
        this.lastError = null;
      } catch {
        this.lastError = 'offline';
      } finally {
        this.refreshing = null;
        this.emit();
      }
    })();
    return this.refreshing;
  }

  /**
   * Version 1.0.0 build 1 could upload a new trip's contents before the trip itself, and lose
   * them: the organizer's own member entry (the trip then showed 0 travelers) and the invite
   * code (nobody could join). Puts back whichever is missing. Runs after a full catch-up.
   */
  private async repair(tripIds: string[]): Promise<void> {
    const { uid, loadMe } = this;
    if (!uid || !loadMe || this.stopped) return;
    for (const id of tripIds) {
      const trip = this.store.get<Trip>(paths.trip(id));
      if (!trip?.memberUids.includes(uid)) continue;
      const organizer = trip.organizerUid === uid;
      const now = Date.now();
      const mine = paths.doc(id, 'members', uid);
      const me = this.store.get(mine) ? null : await loadMe().catch(() => null);
      if (this.stopped) return;
      if (me && !this.store.get(mine)) {
        this.store.set<Member>(mine, {
          id: uid,
          uid,
          displayName: me.displayName,
          avatar: me.avatar,
          role: organizer ? 'organizer' : 'traveler',
          status: 'active',
          joinedAt: organizer ? trip.createdAt : now,
          updatedAt: now,
        });
      }
      const invite = paths.invite(trip.inviteCode);
      if (!organizer || !trip.inviteCode || this.invitesChecked.has(id) || this.isPending(invite)) continue;
      try {
        const found = await this.backend.getRow({ table: 'invites', code: trip.inviteCode });
        if (this.stopped) return;
        this.invitesChecked.add(id);
        if (!found) this.store.set<Invite>(invite, { id: trip.inviteCode, tripId: id, updatedAt: now });
      } catch {
        // Checked again at the next catch-up; a missing code never stops trips from syncing.
      }
    }
  }

  /** Loads every document of these trips; with `exact`, local ones the server no longer has go. */
  private async loadDocs(tripIds: string[], exact: boolean): Promise<void> {
    if (tripIds.length === 0) return;
    const rows = await this.backend.fetchTripDocs(tripIds);
    if (this.stopped) return;
    const seen = new Set<string>();
    this.store.batch(() => {
      for (const r of rows) {
        const { path, data } = fromRow('trip_docs', r);
        seen.add(path);
        this.store.applyRemote(path, data);
      }
      if (!exact) return;
      for (const id of tripIds) {
        for (const p of this.store.paths(paths.trip(id))) {
          if (p === paths.trip(id) || seen.has(p) || this.keepsLocal(p) || !refFor(p)) continue;
          this.store.applyRemote(p, null);
        }
      }
    });
  }

  /** My block list. Its own failure never stops trips from syncing; the phone keeps its copy. */
  private async loadBlocks(): Promise<void> {
    if (!this.uid) return;
    let rows: Row[];
    try {
      rows = await this.backend.fetchBlocks();
    } catch {
      return;
    }
    if (this.stopped) return;
    const seen = new Set<string>();
    this.store.batch(() => {
      for (const r of rows) {
        const { path, data } = fromRow('user_blocks', r);
        seen.add(path);
        this.store.applyRemote(path, data);
      }
      for (const p of this.store.paths(paths.blocks(this.uid!))) {
        if (!seen.has(p) && !this.keepsLocal(p)) this.store.applyRemote(p, null);
      }
    });
  }

  /** A local document a catch-up must not remove even though the server's list lacks it. */
  private keepsLocal(path: string): boolean {
    return this.isPending(path) || this.sentSinceRead.has(path);
  }

  private onRemote = (c: RemoteChange): void => {
    if (this.stopped) return;
    if (c.table === 'trips') {
      const id = String(c.row.id ?? '');
      if (!id) return;
      const path = paths.trip(id);
      const stillMine = c.type !== 'DELETE' && (!this.uid || !Array.isArray(c.row.member_uids) || (c.row.member_uids as string[]).includes(this.uid));
      if (!stillMine) {
        this.trips.delete(id);
        if (!this.isPending(path)) this.store.dropTree(path);
        return;
      }
      this.store.applyRemote(path, fromRow('trips', c.row).data);
      if (!this.trips.has(id)) {
        this.trips.add(id);
        void this.loadDocs([id], false).catch(() => undefined);
      }
      return;
    }
    if (c.type === 'DELETE') {
      const { trip_id, coll, id } = c.row;
      if (trip_id == null || coll == null || id == null) return;
      this.store.applyRemote(`trips/${trip_id}/${coll}/${id}`, null);
      return;
    }
    const { path, data } = fromRow('trip_docs', c.row);
    this.store.applyRemote(path, data);
  };

  /* ─────────── online-only operations ─────────── */

  /**
   * Joining needs the server: you can't read a trip before you're a member. join_trip() checks
   * the code and adds only you; then the trip and its contents load straight away.
   */
  async joinByCode(code: string, member: Doc & { uid: string }): Promise<string | null> {
    const tripId = await this.backend.joinTrip(code, member);
    if (!tripId) return null;
    const row = await this.backend.getRow({ table: 'trips', id: tripId });
    if (row) {
      const { path, data } = fromRow('trips', row);
      this.store.applyRemote(path, data);
    }
    this.trips.add(tripId);
    await this.loadDocs([tripId], false);
    return tripId;
  }

  /** Read-modify-write on the server (comfort zone minimum). Retries if someone else wrote first. */
  async transact<T extends Doc>(path: string, fn: (current: T | null) => T | null): Promise<T | null> {
    const ref = refFor(path);
    if (!ref) throw new Error(`Not a synced document: ${path}`);
    for (let attempt = 0; attempt < TRANSACT_TRIES; attempt++) {
      const row = await this.backend.getRow(ref);
      const current = row ? (fromRow(ref.table, row).data as T) : null;
      const next = fn(current);
      if (!next) return null;
      const ok = row
        ? await this.backend.updateIf(ref, toRow(ref, next), Number(row.updated_at))
        : await this.backend.insertIfAbsent(ref, toRow(ref, next));
      if (ok) return next;
    }
    throw new Error('busy');
  }
}
