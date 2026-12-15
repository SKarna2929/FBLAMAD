import { DocStore } from '../src/data/docStore';
import { backoffMs, enqueue, hasPending, markFailed, markSent, nextDue, shouldApplyRemote, MAX_BACKOFF_MS } from '../src/logic/outbox';
import type { Doc, SyncOp } from '../src/models';

const op = (id: string, path: string, createdAt: number, data: Doc | null = { id, updatedAt: createdAt }) => ({
  id,
  path,
  op: data ? ('set' as const) : ('delete' as const),
  data,
  createdAt,
});

describe('outbox', () => {
  test('coalesces to the newest state per document (idempotent replay)', () => {
    let q: SyncOp[] = [];
    q = enqueue(q, op('1', 'trips/a', 1));
    q = enqueue(q, op('2', 'trips/b', 2));
    q = enqueue(q, op('3', 'trips/a', 3));
    expect(q.map((x) => x.id)).toEqual(['2', '3']);
  });
  test('never replaces the op that is currently being sent', () => {
    let q = enqueue([], op('1', 'trips/a', 1));
    q = enqueue(q, op('2', 'trips/a', 2), '1');
    expect(q.map((x) => x.id)).toEqual(['1', '2']);
  });
  test('device-only paths never enter the outbox', () => {
    expect(enqueue([], op('1', 'local/photos/p1', 1))).toEqual([]);
  });
  test('FIFO: the oldest due op goes first', () => {
    let q = enqueue([], op('b', 'x/2', 2));
    q = enqueue(q, op('a', 'x/1', 1));
    expect(nextDue(q, 10)?.id).toBe('a');
  });
  test('exponential backoff, capped', () => {
    expect(backoffMs(1)).toBe(1000);
    expect(backoffMs(2)).toBe(2000);
    expect(backoffMs(3)).toBe(4000);
    expect(backoffMs(30)).toBe(MAX_BACKOFF_MS);
    let q = enqueue([], op('a', 'x/1', 0));
    q = markFailed(q, 'a', 100);
    expect(q[0]).toMatchObject({ attempts: 1, nextAttemptAt: 1100 });
    expect(nextDue(q, 500)).toBeNull();
    expect(nextDue(q, 1100)?.id).toBe('a');
    expect(hasPending(q, 'x/1')).toBe(true);
    expect(markSent(q, 'a')).toEqual([]);
  });
  test('last-write-wins, but never over an unsent local change', () => {
    const local = { id: 'a', updatedAt: 10 };
    expect(shouldApplyRemote(local, { id: 'a', updatedAt: 11 }, false)).toBe(true);
    expect(shouldApplyRemote(local, { id: 'a', updatedAt: 9 }, false)).toBe(false);
    expect(shouldApplyRemote(local, { id: 'a', updatedAt: 99 }, true)).toBe(false);
    expect(shouldApplyRemote(undefined, null, false)).toBe(true);
  });
});

describe('DocStore', () => {
  test('reads are synchronous and lists are stable until the collection changes', () => {
    const s = new DocStore();
    s.set('trips/t/items/a', { id: 'a', updatedAt: 1 });
    const first = s.list('trips/t/items');
    expect(first).toHaveLength(1);
    expect(s.list('trips/t/items')).toBe(first);
    s.set('trips/t/items/b', { id: 'b', updatedAt: 1 });
    expect(s.list('trips/t/items')).not.toBe(first);
    expect(s.list('trips/t/items')).toHaveLength(2);
  });
  test('local writes reach persistence and the outbox; remote writes only persistence', () => {
    const persisted: string[] = [];
    const outbox: string[] = [];
    const s = new DocStore({ persist: (p) => persisted.push(p), onLocalWrite: (p) => outbox.push(p) });
    s.set('trips/t', { id: 't', updatedAt: 1 });
    s.applyRemote('trips/u', { id: 'u', updatedAt: 1 });
    expect(persisted).toEqual(['trips/t', 'trips/u']);
    expect(outbox).toEqual(['trips/t']);
  });
  test('update merges and always moves updatedAt forward', () => {
    const s = new DocStore();
    s.set('trips/t', { id: 't', updatedAt: 100, name: 'Old' } as Doc);
    const next = s.update('trips/t', { name: 'New' } as Partial<Doc>, 50) as Doc & { name: string };
    expect(next.name).toBe('New');
    expect(next.updatedAt).toBe(101);
  });
  test('subscribers hear about their collection only, once per batch', () => {
    const s = new DocStore();
    let items = 0;
    let members = 0;
    s.subscribe('trips/t/items', () => items++);
    s.subscribe('trips/t/members', () => members++);
    s.batch(() => {
      s.set('trips/t/items/a', { id: 'a', updatedAt: 1 });
      s.set('trips/t/items/b', { id: 'b', updatedAt: 1 });
    });
    expect(items).toBe(1);
    expect(members).toBe(0);
  });
  test('removeTree syncs deletes; dropTree forgets silently', () => {
    const deletes: string[] = [];
    const s = new DocStore({ onLocalWrite: (p, d) => d === null && deletes.push(p) });
    s.hydrate([
      { path: 'trips/t', data: { id: 't', updatedAt: 1 } },
      { path: 'trips/t/items/a', data: { id: 'a', updatedAt: 1 } },
      { path: 'trips/u', data: { id: 'u', updatedAt: 1 } },
    ]);
    s.removeTree('trips/t');
    expect(deletes.sort()).toEqual(['trips/t', 'trips/t/items/a']);
    s.dropTree('trips/u');
    expect(s.size).toBe(0);
    expect(deletes).toHaveLength(2);
  });
  test('remote changes respect pending local edits', () => {
    const s = new DocStore({ isPending: (p) => p === 'trips/t' });
    s.set('trips/t', { id: 't', updatedAt: 5 });
    expect(s.applyRemote('trips/t', { id: 't', updatedAt: 9 })).toBe(false);
    expect(s.get('trips/t')?.updatedAt).toBe(5);
  });
});
