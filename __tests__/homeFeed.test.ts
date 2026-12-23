import type { Member, Message, StoryItem } from '../src/models';
import { DEFAULT_AVATAR } from '../src/logic/avatar';
import {
  activityFeed,
  askOptions,
  hideBlocked,
  lastActive,
  likersOf,
  lovedLine,
  setLike,
  storyPeople,
  storyReply,
  timeAgo,
  type TripBundle,
  unseenCount,
} from '../src/logic/homeFeed';
import { expense, trip } from './factories';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 22, 18);

const member = (uid: string, over: Partial<Member> = {}): Member => ({
  id: uid, uid, displayName: `Name ${uid}`, role: 'traveler', avatar: DEFAULT_AVATAR, status: 'active', joinedAt: NOW - 60 * DAY, updatedAt: 0, ...over,
});
const post = (id: string, authorUid: string, createdAt: number, over: Partial<StoryItem> = {}): StoryItem => ({
  id, tripId: 't', authorUid, kind: 'photo', takenAt: createdAt, day: '2026-12-22', createdAt, updatedAt: createdAt, thumbBase64: 'x', ...over,
});
const message = (id: string, authorUid: string, createdAt: number, text = 'hi'): Message => ({ id, tripId: 't', authorUid, text, createdAt, updatedAt: createdAt });
const bundle = (over: Partial<TripBundle> = {}): TripBundle => ({
  trip: trip({ createdAt: NOW - 30 * DAY }), members: [member('a'), member('b'), member('c')], messages: [], posts: [], expenses: [], ...over,
});

describe('people I have blocked', () => {
  const b = bundle({
    members: [member('a'), member('b', { likes: { trip: NOW - HOUR, mine: NOW - HOUR } }), member('c')],
    messages: [message('m1', 'b', NOW - HOUR), message('m2', 'c', NOW - 2 * HOUR)],
    posts: [post('p1', 'b', NOW - HOUR), post('p2', 'c', NOW - 2 * HOUR), post('mine', 'a', NOW - 3 * HOUR)],
    expenses: [expense('e1', 9000, 'b', ['a', 'b', 'c'], { createdAt: NOW - HOUR })],
  });

  test('their messages, stories and hearts are gone from Home, and so are they from the story row', () => {
    const [seen] = hideBlocked([b], ['b']);
    expect(seen.messages.map((m) => m.id)).toEqual(['m2']);
    expect(seen.posts.map((p) => p.id)).toEqual(['p2', 'mine']);
    expect(likersOf(seen.members, 'trip')).toEqual([]);
    expect(storyPeople([seen], 'a', new Set(), NOW, ['b']).map((p) => p.uid)).toEqual(['a', 'c']);
    expect(activityFeed([seen], 'a', NOW).filter((x) => x.uid === 'b').map((x) => x.kind)).toEqual(['expense']);
  });

  test('shared bills stay, with their name, because the trip still has to add up', () => {
    const [seen] = hideBlocked([b], ['b']);
    expect(seen.expenses).toBe(b.expenses);
    expect(activityFeed([seen], 'a', NOW).find((x) => x.kind === 'expense')).toMatchObject({ name: 'Name b' });
  });

  test('nothing is copied when nobody is blocked', () => {
    const all = [b];
    expect(hideBlocked(all, [])).toBe(all);
  });
});

describe('story people', () => {
  const who = (b: TripBundle[], seen: string[] = []) => storyPeople(b, 'a', new Set(seen), NOW);

  test('I come first, then new stories (latest first), then seen ones, then the rest by name', () => {
    const b = bundle({
      members: [member('d', { displayName: 'Zed' }), member('c'), member('b'), member('a'), member('e', { displayName: 'Amy' })],
      posts: [post('p1', 'b', NOW - 5 * HOUR), post('p2', 'c', NOW - HOUR)],
    });
    expect(who([b]).map((p) => p.uid)).toEqual(['a', 'c', 'b', 'e', 'd']);
    expect(who([b], ['p2']).map((p) => p.uid)).toEqual(['a', 'b', 'c', 'e', 'd']);
  });

  test('a story holds the last week, oldest first, and says whether any of it is new', () => {
    const b = bundle({ posts: [post('new', 'b', NOW - HOUR), post('old', 'b', NOW - 8 * DAY), post('mid', 'b', NOW - 2 * DAY)] });
    const bea = who([b], ['mid']).find((p) => p.uid === 'b')!;
    expect(bea.posts.map((p) => p.id)).toEqual(['mid', 'new']);
    expect(bea.unseen).toBe(true);
    expect(who([b], ['mid', 'new']).find((p) => p.uid === 'b')!.unseen).toBe(false);
  });

  test('my own story is never "new" to me', () => {
    expect(who([bundle({ posts: [post('p', 'a', NOW - HOUR)] })])[0]).toMatchObject({ uid: 'a', me: true, unseen: false });
  });

  test('someone on two trips appears once, with posts from both', () => {
    const two = [bundle({ posts: [post('p1', 'b', NOW - 2 * HOUR)] }), bundle({ trip: trip({ id: 't2' }), members: [member('a'), member('b', { displayName: 'Bea', updatedAt: 5 })], posts: [post('p2', 'b', NOW - HOUR, { tripId: 't2' })] })];
    const people = who(two);
    expect(people.filter((p) => p.uid === 'b')).toHaveLength(1);
    expect(people.find((p) => p.uid === 'b')).toMatchObject({ name: 'Bea', tripId: 't2' });
    expect(people.find((p) => p.uid === 'b')!.posts).toHaveLength(2);
  });

  test('people who left, and posts Trip Burn has expired, are gone', () => {
    const b = bundle({ members: [member('a'), member('b', { status: 'left' }), member('c')], posts: [post('p', 'c', NOW - HOUR, { expireAtMs: NOW - 1 })] });
    expect(who([b]).map((p) => [p.uid, p.posts.length])).toEqual([['a', 0], ['c', 0]]);
  });
});

describe('activity', () => {
  test('what the crew did, newest first, and never my own', () => {
    const b = bundle({
      members: [member('a', { likes: { trip: NOW } }), member('b', { likes: { trip: NOW - 1 * HOUR } }), member('c', { joinedAt: NOW - 4 * HOUR })],
      messages: [message('m1', 'b', NOW - 2 * HOUR, 'Ramen first?'), message('m2', 'a', NOW)],
      posts: [post('p1', 'c', NOW - 3 * HOUR, { kind: 'checkin', placeName: 'Gion' })],
      expenses: [expense('Dinner', 6400, 'b', ['a', 'b'], { createdAt: NOW - 5 * HOUR })],
    });
    const list = activityFeed([b], 'a', NOW);
    expect(list.map((x) => x.kind)).toEqual(['loved', 'message', 'checkin', 'joined', 'expense']);
    expect(list.map((x) => x.text)).toEqual(['loved Rome', '“Ramen first?”', 'checked in at Gion', 'joined Rome', 'paid for Dinner']);
  });

  test('a heart on my story counts; a heart on someone else’s does not', () => {
    const b = bundle({ members: [member('a'), member('b', { likes: { mine: NOW - HOUR, theirs: NOW - HOUR } })], posts: [post('mine', 'a', NOW - 2 * HOUR), post('theirs', 'c', NOW - 40 * DAY)] });
    expect(activityFeed([b], 'a', NOW).map((x) => x.text)).toEqual(['loved your photo']);
  });

  test('stops at 30 days, leaves out the founding organizer and caps the list', () => {
    const b = bundle({
      members: [member('a'), member('b', { role: 'organizer', joinedAt: NOW - DAY }), member('c', { joinedAt: NOW - 31 * DAY })],
      trip: trip({ createdAt: NOW - DAY }),
      messages: Array.from({ length: 80 }, (_, i) => message(`m${i}`, 'b', NOW - i * 1000)),
    });
    const list = activityFeed([b], 'a', NOW);
    expect(list).toHaveLength(50);
    expect(list.some((x) => x.kind === 'joined')).toBe(false);
  });

  test('the bell counts only what came after I last looked', () => {
    const list = activityFeed([bundle({ members: [member('a'), member('b', { joinedAt: 0 })], messages: [message('1', 'b', NOW - 10), message('2', 'b', NOW - 20)] })], 'a', NOW);
    expect(unseenCount(list, 0)).toBe(2);
    expect(unseenCount(list, NOW - 15)).toBe(1);
    expect(unseenCount(list, NOW)).toBe(0);
  });

  test('last active is the latest thing anyone did', () => {
    expect(lastActive(bundle({ members: [member('a')], messages: [message('m', 'b', NOW - HOUR)], posts: [post('p', 'c', NOW - 2 * HOUR)] }))).toBe(NOW - HOUR);
    expect(lastActive(bundle({ members: [] }))).toBe(NOW - 30 * DAY);
  });
});

describe('hearts', () => {
  test('turn on and off without touching the others', () => {
    const on = setLike({ p1: 1 }, 'trip', true, 9);
    expect(on).toEqual({ p1: 1, trip: 9 });
    expect(setLike(on, 'trip', false, 10)).toEqual({ p1: 1 });
    expect(setLike(undefined, 'p', true, 3)).toEqual({ p: 3 });
  });
  test('keep the newest 300, but always the trip', () => {
    const many: Record<string, number> = { trip: 0 };
    for (let i = 1; i <= 300; i++) many[`p${i}`] = i;
    const next = setLike(many, 'fresh', true, 999);
    expect(Object.keys(next)).toHaveLength(300);
    expect(next).toMatchObject({ trip: 0, fresh: 999 });
    expect(next.p1).toBeUndefined();
  });
  test('who loved it, ignoring people who left and broken records', () => {
    const m = [member('a', { likes: { trip: 5 } }), member('b', { likes: { trip: 3 } }), member('c', { status: 'left', likes: { trip: 1 } }), member('d', { likes: 'x' as never })];
    expect(likersOf(m, 'trip').map((x) => x.uid)).toEqual(['b', 'a']);
  });
  test('reads like a sentence', () => {
    const m = (...u: string[]) => u.map((x) => member(x, { displayName: `${x.toUpperCase()} Smith` }));
    expect(lovedLine([], 'a')).toBeNull();
    expect(lovedLine(m('a'), 'a')).toBe('Loved by you');
    expect(lovedLine(m('b', 'a'), 'a')).toBe('Loved by you and B');
    expect(lovedLine(m('b', 'c', 'd'), 'a')).toBe('Loved by B and 2 others');
  });
});

test('a story reply says what it answers, so it makes sense in the group chat', () => {
  expect(storyReply(post('p', 'b', 0), 'Bea Smith', ' So jealous! ')).toBe('Re: Bea’s photo: So jealous!');
  expect(storyReply(post('p', 'b', 0, { kind: 'checkin', placeName: 'Gion' }), 'Bea', 'Wait for me')).toBe('Re: Bea’s check-in at Gion: Wait for me');
  expect(storyReply(post('p', 'b', 0), 'Bea', '   ')).toBe('');
});

test('time ago', () => {
  const ago = (ms: number) => timeAgo(NOW - ms, NOW);
  expect([ago(-5000), ago(20_000), ago(60_000), ago(5 * 60_000), ago(HOUR), ago(5 * HOUR), ago(DAY), ago(6 * DAY)]).toEqual([
    'Just now', 'Just now', '1 min ago', '5 min ago', '1 hour ago', '5 hours ago', '1 day ago', '6 days ago',
  ]);
  expect(ago(12 * DAY)).toBe('Dec 10');
});

describe('the ask bar', () => {
  const trips = [trip({ id: 'r', name: 'Roman holiday', destination: 'Rome, Italy' }), trip({ id: 'k', name: 'Kyoto crew', destination: 'Kyoto, Japan' })];
  const kinds = (t: string) => askOptions(t, trips).map((o) => o.kind);

  test('nothing typed, nothing offered', () => {
    expect([kinds(''), kinds('   '), kinds('x')]).toEqual([[], [], []]);
  });
  test('a TikTok or Instagram link becomes an idea for the deck, and nothing else', () => {
    expect(askOptions(' https://www.tiktok.com/@a/video/7123456789012345678 ', trips)).toEqual([expect.objectContaining({ kind: 'link', platform: 'tiktok' })]);
    expect(askOptions('https://www.instagram.com/p/Dfhekdcpj6C/', trips)[0]).toMatchObject({ kind: 'link', platform: 'instagram' });
  });
  test('an unsafe link says why instead of searching for it', () => {
    expect(kinds('http://example.com/a')).toEqual(['badLink']);
  });
  test('my trips by name or place come first, then planning a new one', () => {
    expect(askOptions('rom', trips)).toEqual([{ kind: 'trip', tripId: 'r', name: 'Roman holiday' }, { kind: 'plan', place: 'rom' }]);
    expect(askOptions('japan', trips)[0]).toMatchObject({ tripId: 'k' });
  });
  test('an invite code is offered first when it must be a code, second when it could be a city', () => {
    expect(askOptions('k7m-q2x', trips)).toEqual([{ kind: 'join', code: 'K7MQ2X' }]);
    expect(kinds('Sydney')).toEqual(['plan', 'join']);
    expect(kinds('Lisbon')).toEqual(['plan']);
  });
  test('needs letters to be a place', () => {
    expect(kinds('12 34 !')).toEqual([]);
    expect(kinds('東京')).toEqual(['plan']);
  });
});
