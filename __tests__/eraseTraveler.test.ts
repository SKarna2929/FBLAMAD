import { DocStore } from '@/data/docStore';
import { paths } from '@/data/paths';
import { withoutBlocked } from '@/logic/blocking';
import { eraseTraveler, photosBy } from '@/logic/eraseTraveler';
import type { Doc, Trip } from '@/models';
import { expense, item, trip } from './factories';

const put = (s: DocStore, path: string, data: Record<string, unknown> = {}) => s.set(path, { id: path.split('/').pop()!, updatedAt: 1, ...data } as Doc);
const member = (s: DocStore, t: string, uid: string, joinedAt: number, extra = {}) => put(s, paths.doc(t, 'members', uid), { uid, displayName: uid.toUpperCase(), status: 'active', role: 'traveler', joinedAt, ...extra });

let s: DocStore;
beforeEach(() => {
  s = new DocStore();
  s.set(paths.trip('t'), trip({ id: 't', organizerUid: 'a', memberUids: ['a', 'b', 'c'], pinnedMessageId: 'm1' }));
  s.set(paths.trip('solo'), trip({ id: 'solo', organizerUid: 'a', memberUids: ['a'], inviteCode: 'SOLO99' }));
  put(s, paths.invite('SOLO99'), { tripId: 'solo' });
  member(s, 't', 'a', 1, { role: 'organizer' });
  member(s, 't', 'b', 3);
  member(s, 't', 'c', 2);
  put(s, 'trips/t/messages/m1', { authorUid: 'a' });
  put(s, 'trips/t/messages/m2', { authorUid: 'b' });
  put(s, 'trips/t/posts/p1', { authorUid: 'a' });
  put(s, 'trips/t/posts/p2', { authorUid: 'b' });
  put(s, 'trips/t/swipes/a_c1');
  put(s, 'trips/t/swipes/b_c1');
  put(s, 'trips/t/vetoes/a_1');
  put(s, 'trips/t/needs/anon-mine');
  put(s, 'trips/t/needs/anon-other');
  s.set('trips/t/items/i1', item('i1', { rsvp: { a: 'in', b: 'out' } }));
  put(s, 'trips/t/checklist/k1', { assigneeUid: 'a' });
  s.set('trips/t/expenses/e1', expense('e1', 9000, 'a', ['a', 'b', 'c']));
  put(s, paths.block('a', 'b'));
  put(s, paths.block('b', 'a'));
  put(s, paths.block('b', 'c'));
  put(s, 'local/copilot/a_t');
  put(s, 'local/copilot/b_t');
});

test('removes what the person wrote and nothing of anyone else’s', () => {
  expect(photosBy(s, 'a')).toEqual(['p1']);
  eraseTraveler(s, 'a', ['anon-mine'], 100);
  const left = s.paths().filter((p) => !/members|items|checklist|expenses/.test(p)).sort();
  expect(left).toEqual([paths.block('b', 'c'), 'local/copilot/b_t', 'trips/t', 'trips/t/messages/m2', 'trips/t/needs/anon-other', 'trips/t/posts/p2', 'trips/t/swipes/b_c1']);
  expect(s.get('trips/t/items/i1')).toMatchObject({ rsvp: { b: 'out' } });
  expect(s.get('trips/t/checklist/k1')).toMatchObject({ assigneeUid: null });
});

test('hands the trip to the longest-standing member and unpins my announcement', () => {
  eraseTraveler(s, 'a', [], 100);
  expect(s.get<Trip>('trips/t')).toMatchObject({ organizerUid: 'c', memberUids: ['b', 'c'], pinnedMessageId: null });
  expect(s.get('trips/t/members/c')).toMatchObject({ role: 'organizer' });
});

test('keeps expense totals and splits, but not the name', () => {
  const before = s.get('trips/t/expenses/e1');
  eraseTraveler(s, 'a', [], 100);
  expect(s.get('trips/t/expenses/e1')).toEqual(before);
  expect(s.get('trips/t/members/a')).toBeUndefined();
});

test('blocked authors are filtered out; nothing changes when nobody is blocked', () => {
  const posts = [{ authorUid: 'a' }, { authorUid: 'b' }];
  expect(withoutBlocked(posts, [])).toBe(posts);
  expect(withoutBlocked(posts, [{ id: 'b' }])).toEqual([{ authorUid: 'a' }]);
});
