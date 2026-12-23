/**
 * @jest-environment node
 */
import { A, B, C, Harness, pgHarness } from './helpers/pgHarness';

/** Row level security and join_trip, run on real Postgres as three people:
 *  A organizes trip t1, B joins with the code, C is an outsider. */

let h: Harness;
const j = (o: unknown) => JSON.stringify(o);

const tripData = (extra: Record<string, unknown> = {}) => ({ id: 't1', name: 'Kyoto', organizerUid: A, memberUids: [A], updatedAt: 1, ...extra });

async function seed(): Promise<void> {
  await h.as(A, `insert into trips (id, organizer_uid, member_uids, data, updated_at) values ('t1', $1, array[$1]::uuid[], $2, 1)`, [A, j(tripData())]);
  await h.as(A, `insert into invites (code, trip_id, updated_at) values ('ABC123', 't1', 1)`);
  await h.as(A, `insert into trip_docs values ('t1', 'members', $1, $2, 1)`, [A, j({ id: A, uid: A, role: 'organizer', status: 'active' })]);
}
const join = (uid: string, code = 'ABC123') =>
  h.as(uid, `select join_trip($1, $2) as trip`, [code, j({ displayName: 'B', role: 'organizer' })]).then((r) => r[0].trip);
const put = (uid: string, coll: string, id: string, data: Record<string, unknown>) =>
  h.as(uid, `insert into trip_docs (trip_id, coll, id, data, updated_at) values ('t1', $1, $2, $3, 2)
             on conflict (trip_id, coll, id) do update set data = excluded.data, updated_at = excluded.updated_at`, [coll, id, j(data)]);
const count = async (uid: string | null, sql: string) => Number((await h.as(uid, sql))[0]?.n ?? 0);
const denied = (p: Promise<unknown>) => expect(p).rejects.toThrow();

jest.setTimeout(30_000);

beforeAll(async () => {
  h = await pgHarness();
});
beforeEach(async () => {
  await h.reset();
  await seed();
});
afterAll(async () => {
  await h.close();
});

describe('reading', () => {
  test('outsiders and signed-out visitors see nothing', async () => {
    expect(await count(C, 'select count(*) n from trips')).toBe(0);
    expect(await count(C, 'select count(*) n from trip_docs')).toBe(0);
    expect(await count(C, 'select count(*) n from invites')).toBe(0);
    await denied(h.as(null, 'select * from trips'));
    await denied(h.as(null, 'select * from profiles'));
  });
  test('invite codes can’t be listed by members either', async () => {
    await join(B);
    expect(await count(B, 'select count(*) n from invites')).toBe(0);
    expect(await count(A, 'select count(*) n from invites')).toBe(1);
  });
});

describe('join_trip', () => {
  test('join_trip normalizes and rejects unknown codes', async () => {
    expect(await join(B, ' abc-123 ')).toBe('t1');
    expect(await join(C, 'ZZZZZZ')).toBeNull();
    expect(await count(C, 'select count(*) n from trips')).toBe(0);
    const trip = (await h.admin(`select member_uids, data from trips where id = 't1'`))[0] as { member_uids: string[]; data: { memberUids: string[] } };
    expect(trip.member_uids).toEqual([A, B]);
    expect(trip.data.memberUids).toEqual([A, B]);
  });
  test('joining twice keeps one seat, and you can’t make yourself organizer', async () => {
    await join(B);
    await join(B);
    expect((await h.admin(`select member_uids from trips`))[0].member_uids).toEqual([A, B]);
    const m = (await h.as(B, `select data from trip_docs where coll = 'members' and id = $1`, [B]))[0].data as { role: string; uid: string };
    expect(m).toMatchObject({ role: 'traveler', uid: B });
  });
  test('signed-out visitors can’t call it', async () => {
    await denied(h.as(null, `select join_trip('ABC123', '{}')`));
  });
  test('nobody can join by editing the trip row', async () => {
    await denied(h.as(C, `update trips set member_uids = array_append(member_uids, $1) where id = 't1' returning id`, [C]).then((r) => {
      if (r.length === 0) throw new Error('no rows');
    }));
    await h.as(A, `update trips set member_uids = array_append(member_uids, $1) where id = 't1'`, [C]);
    expect((await h.admin(`select member_uids from trips`))[0].member_uids).toEqual([A]);
  });
});

describe('trips', () => {
  test('a new trip starts with only its creator, who must be its organizer; only they delete it', async () => {
    await h.as(B, `insert into trips values ('t2', $1, array[$1, $2]::uuid[], '{}', 1)`, [B, A]);
    expect((await h.admin(`select member_uids, data from trips where id = 't2'`))[0]).toEqual({ member_uids: [B], data: { id: 't2', memberUids: [B], organizerUid: B } });
    await denied(h.as(B, `insert into trips values ('t3', $1, array[$2]::uuid[], '{}', 1)`, [A, B]));
    // Saving over someone else's trip id never takes it over.
    await denied(h.as(C, `insert into trips values ('t1', $1, array[$1]::uuid[], '{}', 1) on conflict (id) do update set data = excluded.data`, [C]));
    await join(B);
    await h.as(B, `delete from trips where id = 't1'`);
    expect(await count(A, 'select count(*) n from trips')).toBe(1);
    await h.as(A, `delete from trips where id = 't1'`);
    expect(Number((await h.admin('select count(*) n from trip_docs'))[0].n)).toBe(0);
    expect(Number((await h.admin('select count(*) n from invites'))[0].n)).toBe(0);
  });
  test('a member’s copy of the trip can’t change it, but they can leave', async () => {
    await join(B);
    await h.as(B, `update trips set data = data || '{"name":"Hacked"}' where id = 't1'`);
    expect(((await h.admin(`select data from trips`))[0].data as { name: string }).name).toBe('Kyoto');
    // Leaving = marking your own member entry as left; the server takes you off the trip.
    await h.as(B, `update trip_docs set data = data || '{"status":"left"}' where coll = 'members' and id = $1`, [B]);
    expect((await h.admin(`select member_uids from trips`))[0].member_uids).toEqual([A]);
    expect(await count(B, 'select count(*) n from trips')).toBe(0);
    // ...and the code lets them back in.
    expect(await join(B)).toBe('t1');
    expect((await h.admin(`select member_uids from trips`))[0].member_uids).toEqual([A, B]);
    expect(((await h.as(B, `select data from trip_docs where coll = 'members' and id = $1`, [B]))[0].data as { status: string }).status).toBe('active');
  });
  test('a stale organizer copy never drops someone who just joined', async () => {
    await join(B);
    await h.as(A, `update trips set member_uids = array[$1]::uuid[], data = $2 where id = 't1'`, [A, j(tripData({ name: 'Kyoto & Osaka' }))]);
    const row = (await h.admin(`select member_uids, data from trips`))[0] as { member_uids: string[]; data: { name: string; memberUids: string[] } };
    expect(row.member_uids).toEqual([A, B]);
    expect(row.data).toMatchObject({ name: 'Kyoto & Osaka', memberUids: [A, B] });
  });
  test('an organizer who leaves hands the trip to the member they made organizer', async () => {
    await join(B);
    await join(C);
    await h.as(A, `update trip_docs set data = data || '{"role":"organizer"}' where coll = 'members' and id = $1`, [C]);
    await h.as(A, `update trip_docs set data = data || '{"status":"left"}' where coll = 'members' and id = $1`, [A]);
    const row = (await h.admin(`select organizer_uid, member_uids from trips`))[0];
    expect(row).toEqual({ organizer_uid: C, member_uids: [B, C] });
  });
  test('when the last person leaves, the trip and everything in it is deleted', async () => {
    await h.as(A, `update trip_docs set data = data || '{"status":"left"}' where coll = 'members' and id = $1`, [A]);
    expect(Number((await h.admin('select count(*) n from trips'))[0].n)).toBe(0);
    expect(Number((await h.admin('select count(*) n from trip_docs'))[0].n)).toBe(0);
  });
  test('I can save my own hearts, but not put them in someone else’s name', async () => {
    await join(B);
    await join(C);
    await h.as(B, `update trip_docs set data = data || '{"likes":{"trip":5}}' where coll = 'members' and id = $1`, [B]);
    await denied(h.as(B, `update trip_docs set data = data || '{"likes":{"trip":5}}' where coll = 'members' and id = $1`, [C]));
    const likes = (uid: string) => h.as(A, `select data -> 'likes' as l from trip_docs where coll = 'members' and id = $1`, [uid]).then((r) => r[0].l);
    expect([await likes(B), await likes(C)]).toEqual([{ trip: 5 }, null]);
  });
  test('travelers can’t remove each other', async () => {
    await join(B);
    await join(C);
    await denied(h.as(B, `update trip_docs set data = data || '{"status":"left"}' where coll = 'members' and id = $1 returning id`, [C]).then((r) => {
      if (r.length === 0) throw new Error('no rows');
    }));
    expect((await h.admin(`select member_uids from trips`))[0].member_uids).toEqual([A, B, C]);
  });
  test('the organizer removes someone marked as left', async () => {
    await join(B);
    await h.as(A, `update trip_docs set data = data || '{"status":"left"}' where coll = 'members' and id = $1`, [B]);
    await h.as(A, `update trips set member_uids = array[$1]::uuid[] where id = 't1'`, [A]);
    expect((await h.admin(`select member_uids from trips`))[0].member_uids).toEqual([A]);
    expect(await count(B, 'select count(*) n from trips')).toBe(0);
  });
});

describe('trip documents', () => {
  beforeEach(async () => {
    await join(B);
  });
  test('swipes and vetoes are your own, by id', async () => {
    await put(B, 'swipes', `${B}_card1`, { uid: B, cardId: 'card1' });
    await denied(put(B, 'swipes', `${A}_card1`, { uid: A }));
    await denied(put(B, 'swipes', `${B}_card2`, { uid: A }));
    await put(B, 'vetoes', `${B}_2`, { uid: B });
    await denied(put(B, 'vetoes', `${B}_3`, { uid: B }));
    await denied(put(C, 'swipes', `${C}_card1`, { uid: C }));
  });
  test('the comfort zone only goes down within a round, and only the organizer starts a new round', async () => {
    await put(B, 'meta', 'comfort', { minTier: 3, epoch: 1, publishedCount: 1 });
    await put(A, 'meta', 'comfort', { minTier: 2, epoch: 1, publishedCount: 2 });
    await denied(put(B, 'meta', 'comfort', { minTier: 4, epoch: 1, publishedCount: 3 }));
    await denied(put(B, 'meta', 'comfort', { minTier: 2, epoch: 1, publishedCount: 1 }));
    await denied(put(B, 'meta', 'comfort', { minTier: 4, epoch: 2, publishedCount: 0 }));
    await put(A, 'meta', 'comfort', { minTier: 4, epoch: 2, publishedCount: 0 });
    await denied(put(B, 'meta', 'comfort', { minTier: 5, epoch: 2, publishedCount: 1 }));
    await denied(put(B, 'meta', 'comfort', { minTier: 1, epoch: 2, publishedCount: 1, secretCap: 4000 }));
    await denied(put(B, 'meta', 'other', { minTier: 1, epoch: 1, publishedCount: 1 }));
  });
  test('decisions are organizer-only', async () => {
    await denied(put(B, 'decisions', 'd1', { title: 'x' }));
    await put(A, 'decisions', 'd1', { title: 'x' });
  });
  test('expenses need a whole positive amount; only payer or organizer change it or delete it', async () => {
    await denied(put(B, 'expenses', 'e1', { amountCents: 0, payerUid: B }));
    await denied(put(B, 'expenses', 'e1', { amountCents: 12.5, payerUid: B }));
    await denied(put(B, 'expenses', 'e1', { amountCents: '100', payerUid: B }));
    await put(A, 'expenses', 'e1', { amountCents: 1000, payerUid: A, splits: [A] });
    await put(B, 'expenses', 'e1', { amountCents: 1000, payerUid: A, splits: [A, B] });
    await denied(put(B, 'expenses', 'e1', { amountCents: 2000, payerUid: A }));
    await h.as(B, `delete from trip_docs where coll = 'expenses' and id = 'e1'`);
    expect(await count(A, `select count(*) n from trip_docs where coll = 'expenses'`)).toBe(1);
    await h.as(A, `delete from trip_docs where coll = 'expenses' and id = 'e1'`);
    expect(await count(A, `select count(*) n from trip_docs where coll = 'expenses'`)).toBe(0);
  });
  test('messages are yours, at most 500 characters, and can’t be edited', async () => {
    await put(B, 'messages', 'm1', { authorUid: B, text: 'hi' });
    await denied(put(B, 'messages', 'm2', { authorUid: A, text: 'hi' }));
    await denied(put(B, 'messages', 'm3', { authorUid: B, text: 'x'.repeat(501) }));
    await denied(put(B, 'messages', 'm1', { authorUid: B, text: 'edited' }));
  });
  test('Trip Burn: the server deletes posts whose time is up, and only those', async () => {
    await join(B);
    await put(B, 'posts', 'old', { authorUid: B, expireAtMs: 1000 });
    await put(B, 'posts', 'later', { authorUid: B, expireAtMs: 4102444800000 });
    await put(B, 'posts', 'kept', { authorUid: B });
    await put(B, 'items', 'i1', { title: 'x', expireAtMs: 1000 });
    await denied(h.as(B, 'select burn_expired_posts()'));
    await h.admin('select burn_expired_posts()');
    const left = await h.admin("select coll, id from trip_docs where coll in ('posts','items') order by coll, id");
    expect(left).toEqual([{ coll: 'items', id: 'i1' }, { coll: 'posts', id: 'kept' }, { coll: 'posts', id: 'later' }]);
  });
  test('posts: thumbnails are capped; the organizer may edit or remove any post', async () => {
    await denied(put(B, 'posts', 'p1', { authorUid: B, thumbBase64: 'x'.repeat(140001) }));
    await put(B, 'posts', 'p1', { authorUid: B, thumbBase64: null, caption: 'a' });
    await denied(put(B, 'posts', 'p2', { authorUid: A }));
    await put(A, 'posts', 'p1', { authorUid: B, thumbBase64: null, caption: 'hidden' });
  });
  test('needs: a named entry must be your own; no extra fields', async () => {
    await put(B, 'needs', B, { flags: ['stairs'], displayName: 'B' });
    await denied(put(B, 'needs', A, { flags: ['stairs'], displayName: 'A' }));
    await put(B, 'needs', 'anon1', { flags: ['stairs'], displayName: null });
    await denied(put(B, 'needs', 'anon2', { flags: [], email: 'x' }));
  });
  test('members: only the organizer changes roles or other people’s rows', async () => {
    await denied(put(B, 'members', B, { uid: B, role: 'organizer', status: 'active' }));
    await put(B, 'members', B, { uid: B, role: 'traveler', status: 'active', displayName: 'Bee' });
    await denied(put(B, 'members', A, { uid: A, role: 'traveler' }));
    await put(A, 'members', B, { uid: B, role: 'co-organizer', status: 'active' });
  });
  test('shared lists are open to every member and closed to outsiders', async () => {
    for (const c of ['items', 'cards', 'checklist', 'payments']) {
      await put(B, c, 'x1', { title: c });
      await denied(put(C, c, 'x2', { title: c }));
    }
    await denied(put(B, 'secrets', 'x', {}));
  });
});

describe('invites and profiles', () => {
  test('only the organizer creates or deletes codes; nobody edits them', async () => {
    await join(B);
    await denied(h.as(B, `insert into invites values ('BBB222', 't1', 1)`));
    await denied(h.as(A, `insert into invites values ('bad code', 't1', 1)`));
    await h.as(A, `update invites set trip_id = 't1' where code = 'ABC123'`);
    await h.as(B, `delete from invites`);
    expect(Number((await h.admin('select count(*) n from invites'))[0].n)).toBe(1);
  });
  test('anyone signed in reads profiles; only you write yours', async () => {
    await h.as(A, `insert into profiles values ($1, '{"displayName":"A"}', 1)`, [A]);
    await denied(h.as(B, `insert into profiles values ($1, '{"displayName":"x"}', 1)`, [A]));
    await h.as(B, `update profiles set data = '{"displayName":"x"}' where uid = $1`, [A]);
    expect(((await h.as(C, `select data from profiles where uid = $1`, [A]))[0].data as { displayName: string }).displayName).toBe('A');
  });
});

describe('AI import daily cap', () => {
  test('only the server counts imports; signed-in people can’t call the counter or read the table', async () => {
    await denied(h.as(A, `select bump_ai_import($1, 30) n`, [A]));
    await denied(h.as(null, `select bump_ai_import($1, 30) n`, [A]));
    expect(Number((await h.admin(`select bump_ai_import($1, 30) n`, [A]))[0].n)).toBe(1);
    const seen = await h.as(A, 'select count(*) n from ai_import_usage').then((r) => Number(r[0].n), () => 0);
    expect(seen).toBe(0);
  });
  test('the count stops one past the limit', async () => {
    for (let i = 0; i < 4; i++) await h.admin(`select bump_ai_import($1, 2)`, [A]);
    expect(Number((await h.admin(`select count from ai_import_usage where uid = $1`, [A]))[0].count)).toBe(3);
  });
});
