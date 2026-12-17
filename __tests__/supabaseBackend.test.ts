import { createSyncBackend } from '@/data/supabaseBackend';
import { isPermanentError } from '@/data/supabaseSync';

type Call = { table: string; op: string; args: unknown[] };

/** Records the query-builder calls; `respond` decides what each finished query returns. */
function fakeClient(respond: (calls: Call[]) => { data?: unknown; error?: unknown }) {
  const log: Call[][] = [];
  const builder = (table: string) => {
    const calls: Call[] = [];
    log.push(calls);
    const b: Record<string, unknown> = {};
    for (const op of ['select', 'insert', 'upsert', 'update', 'delete', 'eq', 'in', 'match', 'order', 'range', 'maybeSingle']) {
      b[op] = (...args: unknown[]) => {
        calls.push({ table, op, args });
        return b;
      };
    }
    b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(respond(calls)).then(ok, bad);
    return b;
  };
  return {
    log,
    client: { from: builder, rpc: async (fn: string, args: unknown) => ({ data: fn === 'join_trip' && (args as { p_code: string }).p_code === 'ABC123' ? 't1' : null, error: null }) },
  };
}

test('a whole trip loads even past the server’s 1000-row page size', async () => {
  const rows = Array.from({ length: 2300 }, (_, i) => ({ trip_id: 't1', coll: 'swipes', id: `s${i}`, data: {}, updated_at: 1 }));
  const { client } = fakeClient((calls) => {
    const range = calls.find((c) => c.op === 'range')!.args as [number, number];
    return { data: rows.slice(range[0], range[1] + 1), error: null };
  });
  const backend = createSyncBackend(client as never);
  expect(await backend.fetchTripDocs(['t1'])).toHaveLength(2300);
});

test('rows are written against their real keys; an invite is never overwritten', async () => {
  const { client, log } = fakeClient(() => ({ data: null, error: null }));
  const backend = createSyncBackend(client as never);
  await backend.upsert({ table: 'trip_docs', tripId: 't1', coll: 'items' as const, id: 'i1' }, { trip_id: 't1' });
  await backend.upsert({ table: 'invites', code: 'ABC123' }, { code: 'ABC123' });
  await backend.upsert({ table: 'trips', id: 't1' }, { id: 't1' });
  const upserts = log.map((calls) => calls.find((c) => c.op === 'upsert')!.args[1]);
  expect(upserts).toEqual([{ onConflict: 'trip_id,coll,id' }, { onConflict: 'code', ignoreDuplicates: true }, { onConflict: 'id' }]);
});

test('server refusals keep their code so sync drops them; lost connections are retried', async () => {
  const refused = fakeClient(() => ({ data: null, error: { code: '42501', message: 'new row violates row-level security policy' } }));
  const offline = fakeClient(() => ({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }));
  const ref = { table: 'trip_docs' as const, tripId: 't1', coll: 'items' as const, id: 'i1' };
  const e1 = await createSyncBackend(refused.client as never).upsert(ref, {}).catch((e: unknown) => e);
  const e2 = await createSyncBackend(offline.client as never).upsert(ref, {}).catch((e: unknown) => e);
  expect(isPermanentError(e1)).toBe(true);
  expect(isPermanentError(e2)).toBe(false);
});

test('updateIf only succeeds when the row was still at the expected version', async () => {
  const hit = fakeClient(() => ({ data: [{ updated_at: 9 }], error: null }));
  const miss = fakeClient(() => ({ data: [], error: null }));
  const ref = { table: 'trip_docs' as const, tripId: 't1', coll: 'meta' as const, id: 'comfort' };
  expect(await createSyncBackend(hit.client as never).updateIf(ref, {}, 5)).toBe(true);
  expect(await createSyncBackend(miss.client as never).updateIf(ref, {}, 5)).toBe(false);
  expect(hit.log[0]).toEqual(expect.arrayContaining([expect.objectContaining({ op: 'eq', args: ['updated_at', 5] })]));
});

test('insertIfAbsent reports “already there” instead of failing', async () => {
  const dup = fakeClient(() => ({ data: null, error: { code: '23505', message: 'duplicate key' } }));
  expect(await createSyncBackend(dup.client as never).insertIfAbsent({ table: 'trip_docs' as const, tripId: 't1', coll: 'meta' as const, id: 'comfort' }, {})).toBe(false);
});

test('joining goes through the server’s join_trip check', async () => {
  const { client } = fakeClient(() => ({ data: null, error: null }));
  const backend = createSyncBackend(client as never);
  expect(await backend.joinTrip('ABC123', { id: 'u2', updatedAt: 1 })).toBe('t1');
  expect(await backend.joinTrip('NOPE00', { id: 'u2', updatedAt: 1 })).toBeNull();
});
