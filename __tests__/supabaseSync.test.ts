import type { Doc, SyncOp } from '@/models';
import { DocStore } from '@/data/docStore';
import { fromRow, refFor, RowRef, toRow, type RowTable } from '@/data/supabaseRows';
import { RemoteChange, SupabaseSync, SyncBackend } from '@/data/supabaseSync';
import { isSamplePath } from '@/demo/samplePaths';

type Row = Record<string, unknown>;
const key = (ref: RowRef) => JSON.stringify(ref);

/** In-memory stand-in for Supabase: rows by table, an error to inject, a change feed. */
class FakeBackend implements SyncBackend {
  rows = new Map<string, { ref: RowRef; row: Row }>();
  sent: string[] = [];
  failNext: { code?: string; message: string }[] = [];
  listener: ((c: RemoteChange) => void) | null = null;
  joinable: Record<string, string> = {};

  private fail() {
    const e = this.failNext.shift();
    if (e) throw Object.assign(new Error(e.message), e);
  }
  seed(path: string, data: Doc) {
    const ref = refFor(path)!;
    this.rows.set(key(ref), { ref, row: toRow(ref, data) });
  }
  async upsert(ref: RowRef, row: Row) {
    this.fail();
    this.sent.push(`set ${key(ref)}`);
    this.rows.set(key(ref), { ref, row });
  }
  async remove(ref: RowRef) {
    this.fail();
    this.sent.push(`del ${key(ref)}`);
    this.rows.delete(key(ref));
  }
  /** When set, reads return a snapshot taken now but only after the gate opens (a slow network). */
  gate: Promise<void> | null = null;
  async fetchTrips() {
    this.fail();
    const snap = [...this.rows.values()].filter((r) => r.ref.table === 'trips').map((r) => r.row);
    if (this.gate) await this.gate;
    return snap;
  }
  async fetchTripDocs(tripIds: string[]) {
    const snap = [...this.rows.values()].filter((r) => r.ref.table === 'trip_docs' && tripIds.includes((r.ref as { tripId: string }).tripId)).map((r) => r.row);
    if (this.gate) await this.gate;
    return snap;
  }
  async getRow(ref: RowRef) {
    return this.rows.get(key(ref))?.row ?? null;
  }
  conflictOnce = false;
  async updateIf(ref: RowRef, row: Row, expected: number) {
    const cur = this.rows.get(key(ref));
    if (this.conflictOnce) {
      this.conflictOnce = false;
      // someone else lowered the tier meanwhile
      this.rows.set(key(ref), { ref, row: { ...cur!.row, updated_at: expected + 1, data: { ...(cur!.row.data as Doc), minTier: 1 } } });
      return false;
    }
    if (!cur || cur.row.updated_at !== expected) return false;
    this.rows.set(key(ref), { ref, row });
    return true;
  }
  async insertIfAbsent(ref: RowRef, row: Row) {
    if (this.rows.has(key(ref))) return false;
    this.rows.set(key(ref), { ref, row });
    return true;
  }
  async joinTrip(code: string) {
    return this.joinable[code] ?? null;
  }
  subscribe(onChange: (c: RemoteChange) => void) {
    this.listener = onChange;
    return () => {
      this.listener = null;
    };
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));
async function settle(n = 20) {
  for (let i = 0; i < n; i++) await flush();
}

function setup(queue: SyncOp[] = []) {
  const backend = new FakeBackend();
  const store = new DocStore();
  let saved: SyncOp[] = queue;
  let n = 0;
  const sync = new SupabaseSync(backend, store, (q) => (saved = q), () => undefined, () => `op${++n}`, isSamplePath);
  sync.loadQueue(queue);
  store.setHooks({ onLocalWrite: sync.record, isPending: sync.isPending });
  return { backend, store, sync, saved: () => saved };
}

const trip = (id = 't1', extra: Partial<Doc> & Record<string, unknown> = {}) => ({ id, name: 'Kyoto', organizerUid: 'u1', memberUids: ['u1'], updatedAt: 1, ...extra });

describe('upload', () => {
  test('outbox survives reload and sends in order', async () => {
    const first = setup();
    first.sync.stop(); // offline: nothing is sent
    first.store.set('trips/t1', trip());
    first.store.set('invites/ABC123', { id: 'ABC123', tripId: 't1', updatedAt: 1 } as Doc);
    first.store.set('trips/t1/expenses/e1', { id: 'e1', amountCents: 500, updatedAt: 2 } as Doc);
    const persisted = first.saved();
    expect(persisted.map((q) => q.path)).toEqual(['trips/t1', 'invites/ABC123', 'trips/t1/expenses/e1']);

    const second = setup(JSON.parse(JSON.stringify(persisted)));
    second.sync.start('u1');
    await settle();
    expect(second.backend.sent).toEqual([
      `set ${key({ table: 'trips', id: 't1' })}`,
      `set ${key({ table: 'invites', code: 'ABC123' })}`,
      `set ${key({ table: 'trip_docs', tripId: 't1', coll: 'expenses', id: 'e1' })}`,
    ]);
    expect(second.saved()).toEqual([]);
    second.sync.stop();
  });
  test('a change the server refuses is dropped instead of blocking the queue', async () => {
    const t = setup();
    t.sync.start('u1');
    await settle();
    t.backend.failNext.push({ code: '42501', message: 'new row violates row-level security policy' });
    t.store.set('trips/t1/swipes/x', { id: 'x', updatedAt: 1 } as Doc);
    t.store.set('trips/t1/items/i1', { id: 'i1', updatedAt: 1 } as Doc);
    await settle();
    expect(t.backend.sent).toEqual([`set ${key({ table: 'trip_docs', tripId: 't1', coll: 'items', id: 'i1' })}`]);
    expect(t.saved()).toEqual([]);
    t.sync.stop();
  });
  test('a network failure keeps the change and retries later', async () => {
    const t = setup();
    t.sync.start('u1');
    await settle();
    t.backend.failNext.push({ message: 'Failed to fetch' });
    t.store.set('trips/t1/items/i1', { id: 'i1', updatedAt: 1 } as Doc);
    await settle();
    expect(t.saved().map((q) => q.path)).toEqual(['trips/t1/items/i1']);
    t.sync.kick();
    await settle();
    expect(t.saved()).toEqual([]);
    t.sync.stop();
  });
  test('deletes are sent as deletes; device-only paths never leave the phone', async () => {
    const t = setup();
    t.sync.start('u1');
    t.store.set('local/prefs', { id: 'prefs', updatedAt: 1 });
    t.store.set('trips/t1/items/i1', { id: 'i1', updatedAt: 1 } as Doc);
    t.store.remove('trips/t1/items/i1');
    await settle();
    expect(t.backend.sent.filter((s) => s.startsWith('del'))).toHaveLength(1);
    expect(t.backend.sent.some((s) => s.includes('prefs'))).toBe(false);
    t.sync.stop();
  });
});

describe('download', () => {
  test('start loads my trips and everything in them, and drops trips I’m no longer on', async () => {
    const t = setup();
    t.backend.seed('trips/t1', trip());
    t.backend.seed('trips/t1/items/i1', { id: 'i1', title: 'Fushimi', updatedAt: 3 } as Doc);
    t.store.applyRemote('trips/old', trip('old'));
    t.store.applyRemote('trips/old/items/x', { id: 'x', updatedAt: 1 });
    t.sync.start('u1');
    await settle();
    expect(t.store.get('trips/t1')).toMatchObject({ name: 'Kyoto' });
    expect(t.store.get('trips/t1/items/i1')).toMatchObject({ title: 'Fushimi' });
    expect(t.store.get('trips/old')).toBeUndefined();
    expect(t.store.get('trips/old/items/x')).toBeUndefined();
    t.sync.stop();
  });
  test('a trip created on this phone but not uploaded yet is kept', async () => {
    const t = setup();
    t.sync.start('u1');
    await settle();
    t.backend.failNext.push({ message: 'Failed to fetch' }); // the upload fails
    t.store.set('trips/new', trip('new'));
    await settle();
    expect(t.store.get('trips/new')).toBeDefined();
    t.sync.stop();
  });
  test('a trip or item saved while a catch-up is under way isn’t removed by that catch-up’s older list', async () => {
    const t = setup();
    t.backend.seed('trips/t1', trip());
    t.sync.start('u1');
    await settle();
    let open!: () => void;
    t.backend.gate = new Promise((r) => (open = r));
    const catchUp = t.sync.refresh(); // reads the server before the new trip exists
    t.store.set('trips/new', trip('new'));
    t.store.set('trips/t1/items/i2', { id: 'i2', updatedAt: 5 } as Doc);
    await settle(); // both uploads finish while the catch-up is still waiting
    expect(t.saved()).toEqual([]);
    open();
    await catchUp;
    expect(t.store.get('trips/new')).toBeDefined();
    expect(t.store.get('trips/t1/items/i2')).toBeDefined();
    t.sync.stop();
  });
  test('live changes arrive: insert, update, delete', async () => {
    const t = setup();
    t.backend.seed('trips/t1', trip());
    t.sync.start('u1');
    await settle();
    const row = (path: string, data: Doc) => toRow(refFor(path)!, data);
    t.backend.listener!({ table: 'trip_docs', type: 'INSERT', row: row('trips/t1/messages/m1', { id: 'm1', text: 'hi', updatedAt: 5 } as Doc) });
    expect(t.store.get('trips/t1/messages/m1')).toMatchObject({ text: 'hi' });
    t.backend.listener!({ table: 'trips', type: 'UPDATE', row: row('trips/t1', trip('t1', { name: 'Kyoto & Osaka', updatedAt: 9 })) });
    expect(t.store.get('trips/t1')).toMatchObject({ name: 'Kyoto & Osaka' });
    t.backend.listener!({ table: 'trip_docs', type: 'DELETE', row: { trip_id: 't1', coll: 'messages', id: 'm1' } });
    expect(t.store.get('trips/t1/messages/m1')).toBeUndefined();
    t.sync.stop();
  });
  test('remote delete of trip drops its tree', async () => {
    const t = setup();
    t.backend.seed('trips/t1', trip());
    t.backend.seed('trips/t1/items/i1', { id: 'i1', updatedAt: 3 } as Doc);
    t.sync.start('u1');
    await settle();
    t.backend.listener!({ table: 'trips', type: 'DELETE', row: { id: 't1' } });
    expect(t.store.paths('trips/t1')).toEqual([]);
    t.sync.stop();
  });
  test('pending local write is not overwritten by remote', async () => {
    const t = setup();
    t.backend.seed('trips/t1', trip());
    t.sync.start('u1');
    await settle();
    t.sync.stop(); // keep the next write waiting
    t.store.set('trips/t1/items/i1', { id: 'i1', title: 'mine', updatedAt: 10 } as Doc);
    t.backend.listener?.({ table: 'trip_docs', type: 'UPDATE', row: toRow(refFor('trips/t1/items/i1')!, { id: 'i1', title: 'theirs', updatedAt: 20 } as Doc) });
    expect(t.store.get('trips/t1/items/i1')).toMatchObject({ title: 'mine' });
  });
  test('a trip that appears live (joined on another phone) brings its contents', async () => {
    const t = setup();
    t.sync.start('u1');
    await settle();
    t.backend.seed('trips/t2', trip('t2'));
    t.backend.seed('trips/t2/items/i9', { id: 'i9', title: 'Gion', updatedAt: 2 } as Doc);
    t.backend.listener!({ table: 'trips', type: 'UPDATE', row: toRow(refFor('trips/t2')!, trip('t2')) });
    await settle();
    expect(t.store.get('trips/t2/items/i9')).toMatchObject({ title: 'Gion' });
    t.sync.stop();
  });
});

describe('sample trips online', () => {
  test('sample trips stay on the phone: never uploaded, never removed by catch-up', async () => {
    const t = setup();
    t.backend.seed('trips/t1', trip());
    t.sync.start('u1');
    await settle();
    t.store.set('trips/sample-kyoto', trip('sample-kyoto'));
    t.store.set('trips/sample-kyoto/swipes/anna_c1', { id: 'anna_c1', uid: 'anna', updatedAt: 1 } as Doc);
    t.store.set('invites/KYTQ27', { id: 'KYTQ27', tripId: 'sample-kyoto', updatedAt: 1 } as Doc);
    await settle();
    expect(t.backend.sent).toEqual([]);
    expect(t.saved()).toEqual([]);
    await t.sync.refresh();
    expect(t.store.get('trips/sample-kyoto')).toBeDefined();
    expect(t.store.get('trips/sample-kyoto/swipes/anna_c1')).toBeDefined();
    expect(t.store.get('trips/t1')).toBeDefined();
    t.sync.stop();
  });
  test('isSamplePath matches only the sample trips and their codes', () => {
    expect(isSamplePath('trips/sample-rome')).toBe(true);
    expect(isSamplePath('trips/sample-rome/items/x')).toBe(true);
    expect(isSamplePath('invites/RMEX26')).toBe(true);
    expect(isSamplePath('trips/sample-romeo')).toBe(false);
    expect(isSamplePath('trips/t1/items/sample-rome')).toBe(false);
    expect(isSamplePath('invites/ABC123')).toBe(false);
  });
});

describe('online-only operations', () => {
  test('joinByCode returns null for unknown code', async () => {
    const t = setup();
    t.sync.start('u1');
    expect(await t.sync.joinByCode('ZZZZZZ', { id: 'u2', uid: 'u2', updatedAt: 1 })).toBeNull();
    t.sync.stop();
  });
  test('joinByCode loads the trip right away', async () => {
    const t = setup();
    t.sync.start('u2');
    t.backend.joinable.ABC123 = 't1';
    t.backend.seed('trips/t1', trip('t1', { memberUids: ['u1', 'u2'] }));
    t.backend.seed('trips/t1/items/i1', { id: 'i1', updatedAt: 3 } as Doc);
    expect(await t.sync.joinByCode('ABC123', { id: 'u2', uid: 'u2', updatedAt: 1 })).toBe('t1');
    expect(t.store.get('trips/t1')).toBeDefined();
    expect(t.store.get('trips/t1/items/i1')).toBeDefined();
    t.sync.stop();
  });
  test('transact retries on a stale updated_at', async () => {
    const t = setup();
    t.backend.seed('trips/t1/meta/comfort', { id: 'comfort', minTier: 3, epoch: 1, publishedCount: 1, updatedAt: 5 } as Doc);
    t.backend.conflictOnce = true;
    const seen: number[] = [];
    const out = await t.sync.transact<Doc & { minTier: number }>('trips/t1/meta/comfort', (cur) => {
      seen.push(cur!.minTier);
      return { ...cur!, minTier: Math.min(cur!.minTier, 2), updatedAt: 50 };
    });
    expect(seen).toEqual([3, 1]);
    expect(out!.minTier).toBe(1);
    const stored = fromRow('trip_docs' as RowTable, (await t.backend.getRow(refFor('trips/t1/meta/comfort')!))!);
    expect(stored.data).toMatchObject({ minTier: 1 });
  });
  test('transact creates the document when it doesn’t exist yet', async () => {
    const t = setup();
    const out = await t.sync.transact<Doc & { minTier: number }>('trips/t1/meta/comfort', (cur) => ({ id: 'comfort', minTier: cur ? 9 : 2, updatedAt: 7 }));
    expect(out!.minTier).toBe(2);
  });
});
