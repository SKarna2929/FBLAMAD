/**
 * @jest-environment node
 */
import { A, B, C, Harness, pgHarness } from './helpers/pgHarness';

/** Account deletion, reports and blocks on real Postgres. A organizes t1; B and C join it. */
let h: Harness;
const denied = (p: Promise<unknown>) => expect(p).rejects.toThrow();
const j = (o: unknown) => JSON.stringify(o);
const put = (uid: string, coll: string, id: string, data: Record<string, unknown>, trip = 't1') =>
  h.as(uid, `insert into trip_docs (trip_id, coll, id, data, updated_at) values ($1, $2, $3, $4, 2)`, [trip, coll, id, j(data)]);
const ids = async (coll: string) => (await h.admin(`select id from trip_docs where coll = $1 order by id`, [coll])).map((r) => r.id);
const newTrip = async (id: string, code: string) => {
  await h.as(A, `insert into trips values ($1, $2, array[$2]::uuid[], '{}', 1)`, [id, A]);
  await h.as(A, `insert into invites values ($1, $2, 1)`, [code, id]);
  await put(A, 'members', A, { uid: A, role: 'organizer', status: 'active', displayName: 'Ann', joinedAt: 1 }, id);
};
const report = (uid: string, coll: string, id: string, reason = 'spam', trip = 't1') => h.as(uid, `select report_content($1, $2, $3, $4, ' note ')`, [trip, coll, id, reason]);

jest.setTimeout(60_000);
beforeAll(async () => {
  h = await pgHarness();
});
beforeEach(async () => {
  await h.reset();
  await newTrip('t1', 'ABC123');
  for (const u of [B, C]) await h.as(u, `select join_trip('ABC123', $1)`, [j({ displayName: 'x', joinedAt: u === C ? 2 : 3 })]);
});
afterAll(async () => {
  await h.close();
});

describe('delete_account', () => {
  test('removes everything personal, everywhere, and the sign-in', async () => {
    await newTrip('solo', 'SOLO99');
    await h.as(A, `insert into profiles values ($1, '{"displayName":"Ann"}', 1)`, [A]);
    await h.as(A, `insert into user_blocks (blocker_uid, blocked_uid) values ($1, $2)`, [A, B]);
    await h.as(B, `insert into user_blocks (blocker_uid, blocked_uid) values ($1, $2)`, [B, A]);
    await put(A, 'messages', 'm1', { authorUid: A, text: 'hi' });
    await put(B, 'messages', 'm2', { authorUid: B, text: 'yo' });
    await h.as(A, `update trips set data = data || '{"pinnedMessageId":"m1"}' where id = 't1'`);
    await put(A, 'posts', 'p1', { authorUid: A });
    await put(B, 'posts', 'p2', { authorUid: B });
    await put(A, 'swipes', `${A}_c1`, { uid: A });
    await put(B, 'swipes', `${B}_c1`, { uid: B });
    await put(A, 'vetoes', `${A}_1`, { uid: A });
    await put(A, 'needs', 'anon-mine', { flags: ['vegan'], displayName: null });
    await put(B, 'needs', 'anon-theirs', { flags: ['vegan'], displayName: null });
    await put(A, 'needs', A, { flags: ['vegan'], displayName: 'Ann' });
    await put(A, 'items', 'i1', { title: 'x', rsvp: { [A]: 'in', [B]: 'out' } });
    await put(A, 'checklist', 'k1', { text: 'x', assigneeUid: A });
    const bill = { amountCents: 9000, payerUid: A, splitCents: { [A]: 3000, [B]: 3000, [C]: 3000 } };
    await put(A, 'expenses', 'e1', bill);

    await h.as(A, `select delete_account(array['anon-mine'])`);

    expect(await ids('messages')).toEqual(['m2']);
    expect(await ids('posts')).toEqual(['p2']);
    expect(await ids('swipes')).toEqual([`${B}_c1`]);
    expect(await ids('vetoes')).toEqual([]);
    expect(await ids('needs')).toEqual(['anon-theirs']);
    expect(await ids('members')).toEqual([B, C]);
    expect((await h.admin(`select data from trip_docs where id = 'i1'`))[0].data).toMatchObject({ rsvp: { [B]: 'out' } });
    expect((await h.admin(`select data->'rsvp' r from trip_docs where id = 'i1'`))[0].r).toEqual({ [B]: 'out' });
    expect((await h.admin(`select data from trip_docs where id = 'k1'`))[0].data).toMatchObject({ assigneeUid: null });
    expect((await h.admin(`select data from trip_docs where id = 'e1'`))[0].data).toMatchObject(bill);
    expect(await h.admin(`select id from trips`)).toEqual([{ id: 't1' }]);
    for (const t of ['profiles', 'user_blocks']) expect(await h.admin(`select * from ${t}`)).toEqual([]);
    expect(await h.admin(`select id from auth.users where id = $1`, [A])).toEqual([]);
    expect(j(await h.admin(`select * from trip_docs`))).not.toContain('Ann');
  });
  test('hands an organized trip to the longest-standing member, who can run it', async () => {
    await h.as(A, `select delete_account()`);
    const t = (await h.admin(`select organizer_uid, member_uids, data from trips`))[0];
    expect(t).toMatchObject({ organizer_uid: C, member_uids: [B, C], data: { organizerUid: C, memberUids: [B, C] } });
    expect((await h.admin(`select data->>'role' r from trip_docs where coll = 'members' and id = $1`, [C]))[0].r).toBe('organizer');
    await h.as(C, `update trips set data = data || '{"name":"Ours"}'`);
    expect((await h.admin(`select data->>'name' n from trips`))[0].n).toBe('Ours');
  });
  test('also covers trips they left earlier', async () => {
    await put(B, 'messages', 'm2', { authorUid: B, text: 'yo' });
    await h.as(B, `update trip_docs set data = data || '{"status":"left"}' where coll = 'members' and id = $1`, [B]);
    await h.as(B, `select delete_account()`);
    expect(await ids('messages')).toEqual([]);
    expect(await ids('members')).toEqual([A, C]);
  });
  test('tokens can’t be used on trips you aren’t on, or to remove named needs; signed-out callers are refused; twice is fine', async () => {
    await h.as(A, `insert into trips values ('t2', $1, array[$1]::uuid[], '{}', 1)`, [A]);
    await put(A, 'needs', 'anon-x', { flags: [] }, 't2');
    await put(A, 'needs', A, { flags: [] });
    await h.as(B, `select delete_account(array['anon-x', $1])`, [A]);
    expect(await ids('needs')).toEqual([A, 'anon-x'].sort());
    await h.as(B, `select delete_account()`);
    await denied(h.as(null, `select delete_account()`));
  });
});

describe('reports', () => {
  beforeEach(async () => {
    await put(B, 'messages', 'm2', { authorUid: B, text: 'rude' });
  });
  test('keep the server’s own copy, once per person, readable only by the reporter', async () => {
    await report(A, 'messages', 'm2');
    await report(A, 'messages', 'm2', 'hate');
    const rows = await h.as(A, `select reason, details, author_uid, status, snapshot->>'text' as text from content_reports`);
    expect(rows).toEqual([{ reason: 'spam', details: 'note', author_uid: B, status: 'open', text: 'rude' }]);
    expect(await h.as(B, `select * from content_reports`)).toEqual([]);
    await denied(h.as(A, `insert into content_reports (reporter_uid, trip_id, coll, content_id, reason) values ($1, 't1', 'messages', 'zz', 'spam')`, [A]));
    await denied(h.as(A, `update content_reports set status = 'dismissed'`));
    await denied(h.as(A, `delete from content_reports`));
    await denied(h.as(null, `select * from content_reports`));
  });
  test('only real content, on your own trips, by someone else, for a known reason', async () => {
    await denied(report(A, 'messages', 'nope'));
    await denied(report(B, 'messages', 'm2'));
    await denied(report(A, 'needs', 'm2'));
    await denied(report(A, 'messages', 'm2', 'because'));
    await h.as(C, `update trip_docs set data = data || '{"status":"left"}' where coll = 'members' and id = $1`, [C]);
    await denied(report(C, 'messages', 'm2'));
  });
  test('survive the message being deleted; lose their content when the author’s account goes', async () => {
    await report(A, 'messages', 'm2');
    await h.as(B, `delete from trip_docs where id = 'm2'`);
    expect((await h.admin(`select snapshot->>'text' t from content_reports`))[0].t).toBe('rude');
    await h.as(B, `select delete_account()`);
    await h.as(A, `select delete_account()`);
    expect(await h.admin(`select reporter_uid, author_uid, snapshot, details, reason from content_reports`)).toEqual([{ reporter_uid: null, author_uid: null, snapshot: null, details: null, reason: 'spam' }]);
  });
});

test('blocks are private, your own, and never of yourself', async () => {
  const block = (as: string, from: string, to: string) => h.as(as, `insert into user_blocks (blocker_uid, blocked_uid, blocked_name, updated_at) values ($1, $2, 'x', 1) on conflict do nothing`, [from, to]);
  await block(A, A, B);
  await block(A, A, B);
  await denied(block(A, C, B));
  await denied(block(A, A, A));
  expect(await h.as(B, `select * from user_blocks`)).toEqual([]);
  await h.as(B, `delete from user_blocks`);
  expect((await h.as(A, `select * from user_blocks`)).length).toBe(1);
  await h.as(A, `delete from user_blocks`);
  expect(await h.admin(`select * from user_blocks`)).toEqual([]);
  await denied(h.as(null, `select * from user_blocks`));
});
