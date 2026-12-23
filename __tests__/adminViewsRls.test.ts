/**
 * @jest-environment node
 */
import { A, B, Harness, pgHarness } from './helpers/pgHarness';

/** The team's readable views: names instead of ids, closed to app users, and never broken by one bad row. */
let h: Harness;
const GONE = '00000000-0000-4000-8000-0000000000ff';
const VIEWS = ['people', 'trips', 'trip_members', 'messages', 'story_posts', 'reports', 'plans', 'trip_ideas', 'swipes', 'decisions', 'checklist', 'needs', 'expenses', 'payments'];
const put = (coll: string, id: string, data: unknown) =>
  h.admin(`insert into trip_docs (trip_id, coll, id, data, updated_at) values ('t1', $1, $2, $3, 1)`, [coll, id, JSON.stringify(data)]);
const all = (view: string) => h.admin(`select * from admin.${view}`);

jest.setTimeout(60_000);
beforeAll(async () => {
  h = await pgHarness();
  await h.admin(`update auth.users set email = 'ann@example.com' where id = $1`, [A]);
  await h.admin(`insert into profiles values ($1, '{"displayName":"Ann","vibes":["foodie","beach"],"pace":"chill"}', 1)`, [A]);
  await h.admin(`insert into trips values ('t1', $1, array[$1, $2]::uuid[], '{"name":"Rome","destination":"Rome, Italy","createdAt":1700000000000}', 1)`, [A, B]);
  await put('members', B, { uid: B, displayName: 'Bo', role: 'traveler', joinedAt: 1700000000000 });
  await put('messages', 'm1', { authorUid: B, text: 'hi', createdAt: 1700000000000 });
  await put('expenses', 'e1', { description: 'Dinner', amountCents: 9050, payerUid: GONE, splitCents: { [A]: 4525, [B]: 4525 } });
  await put('needs', 'anon-x', { flags: ['vegan'], displayName: null });
  await put('cards', 'c1', { title: 'Colosseum' });
  await put('swipes', `${A}_c1`, { uid: A, cardId: 'c1', decision: 'must' });
});
afterAll(() => h.close());

test('shows names, dates and dollars', async () => {
  expect((await all('people')).find((p) => p.user_id === A)).toMatchObject({ name: 'Ann', email: 'ann@example.com', trip_names: 'Rome', travel_style: 'foodie, beach' });
  expect((await all('trips'))[0]).toMatchObject({ trip: 'Rome', organizer: 'Ann', crew: 'Ann, Bo', people: 2, spent_usd: '90.50' });
  expect((await all('messages'))[0]).toMatchObject({ trip: 'Rome', sender: 'Bo', message: 'hi' });
  expect((await all('expenses'))[0]).toMatchObject({ expense: 'Dinner', amount_usd: '90.50', paid_by: 'Former traveler' });
  expect((await all('expenses'))[0].split).toContain('Bo $45.25');
  expect((await all('trip_ideas'))[0]).toMatchObject({ idea: 'Colosseum', yes_votes: 1, no_votes: 0 });
  expect((await all('swipes'))[0]).toMatchObject({ name: 'Ann', idea: 'Colosseum', answer: 'must' });
  expect((await all('needs'))[0]).toMatchObject({ name: 'Anonymous', needs: 'vegan' });
});

test('app users, signed in or not, can read none of it', async () => {
  for (const uid of [A, null]) {
    for (const v of VIEWS) await expect(h.as(uid, `select * from admin.${v}`)).rejects.toThrow(/permission denied/);
    await expect(h.as(uid, `select admin.who($1)`, [B])).rejects.toThrow(/permission denied/);
  }
});

test('an odd row leaves every view working', async () => {
  const odd = { createdAt: 'soon', amountCents: 'lots', splitCents: [], flags: 'x', at: {}, joinedAt: -5, deadlineAt: 1e300, estCostCents: null, displayName: 7, location: 3, source: 'x' };
  for (const c of ['members', 'cards', 'swipes', 'vetoes', 'items', 'decisions', 'expenses', 'payments', 'messages', 'checklist', 'posts', 'needs']) await put(c, `odd-${c}`, odd);
  for (const v of VIEWS) await expect(all(v)).resolves.toBeDefined();
});
