import type { AvatarConfig, Expense, Member, Message, SocialPlatform, StoryItem, Trip } from '@/models';
import { parseImportUrl } from './aiImport';
import { withoutBlocked } from './blocking';
import { formatDay, isoFromEpoch } from './dates';
import { isValidInviteCode, normalizeInviteCode } from './inviteCode';

/**
 * The social side of Home, kept pure so it can be tested without a phone. Everything here is worked
 * out from what the crew really added (photos, check-ins, notes, messages, bills, hearts): there is
 * no separate feed to keep in step, and nothing to show until somebody does something.
 */

/** One trip and the documents Home reads. `members` includes people who left. */
export interface TripBundle {
  trip: Trip;
  members: Member[];
  messages: Message[];
  posts: StoryItem[];
  expenses: Expense[];
}

/**
 * Leaves out what people I've blocked wrote or loved. Their share of the bills stays, because the
 * trip still has to add up. Returns the same array when nobody is blocked.
 */
export function hideBlocked(bundles: TripBundle[], blocked: readonly string[]): TripBundle[] {
  if (blocked.length === 0) return bundles;
  const people = blocked.map((id) => ({ id }));
  return bundles.map((b) => ({
    ...b,
    members: b.members.map((m) => (blocked.includes(m.uid) ? { ...m, likes: undefined } : m)),
    messages: withoutBlocked(b.messages, people),
    posts: withoutBlocked(b.posts, people),
  }));
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A memory stays in the story row for a week. It lives on in the trip's Story Board. */
export const STORY_DAYS = 7;
const ACTIVITY_DAYS = 30;
const ACTIVITY_MAX = 50;
const LIKES_MAX = 300;
/** The key of a heart on the trip itself; every other key is a story's id. */
export const TRIP_LIKE = 'trip';

const POST_WORD: Record<StoryItem['kind'], string> = { photo: 'photo', checkin: 'check-in', note: 'note' };

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'Someone';

/** "Just now", "5 min ago", "2 hours ago", "3 days ago", then the date. */
export function timeAgo(at: number, now: number): string {
  const ms = now - at;
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 || unit === 'min' ? '' : 's'} ago`;
  if (ms < 60_000) return 'Just now';
  if (ms < HOUR) return say(Math.floor(ms / 60_000), 'min');
  if (ms < DAY) return say(Math.floor(ms / HOUR), 'hour');
  if (ms < 7 * DAY) return say(Math.floor(ms / DAY), 'day');
  return formatDay(isoFromEpoch(at));
}

/* ───────────────────────────── Stories ───────────────────────────── */

export interface StoryPerson {
  uid: string;
  name: string;
  avatar: AvatarConfig;
  /** Where their story (or, without one, our chat) is. */
  tripId: string;
  /** The last week's memories, oldest first. */
  posts: StoryItem[];
  /** Has something I haven't opened. */
  unseen: boolean;
  me: boolean;
}

/** Everyone I travel with and haven't blocked, once each: me, then new stories, then seen ones, then the rest. */
export function storyPeople(bundles: TripBundle[], myUid: string, seen: ReadonlySet<string>, now: number, blocked: readonly string[] = []): StoryPerson[] {
  const people = new Map<string, { member: Member; tripId: string; posts: StoryItem[] }>();
  for (const { trip, members, posts } of bundles) {
    const live = posts.filter((p) => p.createdAt > now - STORY_DAYS * DAY && !(p.expireAtMs != null && p.expireAtMs <= now));
    for (const m of members) {
      if (m.status !== 'active' || blocked.includes(m.uid)) continue;
      const mine = live.filter((p) => p.authorUid === m.uid);
      const known = people.get(m.uid);
      if (!known) people.set(m.uid, { member: m, tripId: trip.id, posts: mine });
      else {
        known.posts.push(...mine);
        if (m.updatedAt > known.member.updatedAt) known.member = m;
      }
    }
  }
  const latest = (p: StoryPerson) => p.posts[p.posts.length - 1]?.createdAt ?? 0;
  const rank = (p: StoryPerson) => (p.me ? 0 : p.unseen ? 1 : p.posts.length > 0 ? 2 : 3);
  return [...people.values()]
    .map(({ member, tripId, posts }): StoryPerson => {
      const sorted = [...posts].sort((a, b) => a.createdAt - b.createdAt);
      const me = member.uid === myUid;
      return {
        uid: member.uid,
        name: member.displayName,
        avatar: member.avatar,
        tripId: sorted[sorted.length - 1]?.tripId ?? tripId,
        posts: sorted,
        unseen: !me && sorted.some((p) => !seen.has(p.id)),
        me,
      };
    })
    .sort((a, b) => rank(a) - rank(b) || latest(b) - latest(a) || a.name.localeCompare(b.name));
}

/** A reply goes to the trip's chat, so it starts with the story it answers. Empty if nothing was typed. */
export function storyReply(post: StoryItem, authorName: string, text: string): string {
  const words = text.trim();
  if (!words) return '';
  return `Re: ${firstName(authorName)}’s ${POST_WORD[post.kind]}${post.placeName ? ` at ${post.placeName}` : ''}: ${words}`;
}

/* ───────────────────────────── Activity ───────────────────────────── */

export type ActivityKind = StoryItem['kind'] | 'message' | 'expense' | 'joined' | 'loved';

export interface Activity {
  id: string;
  kind: ActivityKind;
  uid: string;
  name: string;
  avatar: AvatarConfig | null;
  tripId: string;
  tripName: string;
  /** Reads on from the name: "Maya" + "checked in at Gion". */
  text: string;
  at: number;
  /** The expense it's about, so a tap can open it. */
  refId?: string;
  /** A heart on the trip itself rather than on one of my memories. */
  tripLove?: boolean;
}

function postText(p: StoryItem): string {
  if (p.kind === 'checkin') return p.placeName ? `checked in at ${p.placeName}` : 'checked in';
  if (p.kind === 'note') return 'wrote a note';
  return p.placeName ? `added a photo at ${p.placeName}` : 'added a photo';
}

/** What the rest of the crew did in the last 30 days, newest first. */
export function activityFeed(bundles: TripBundle[], myUid: string, now: number): Activity[] {
  const out: Activity[] = [];
  for (const { trip, members, messages, posts, expenses } of bundles) {
    const byUid = new Map(members.map((m) => [m.uid, m]));
    const add = (kind: ActivityKind, id: string, uid: string, at: number, text: string, more?: Pick<Activity, 'refId' | 'tripLove'>) => {
      if (uid === myUid || !(at > now - ACTIVITY_DAYS * DAY)) return;
      const m = byUid.get(uid);
      out.push({ id: `${trip.id}:${kind}:${id}`, kind, uid, name: m?.displayName ?? 'Former traveler', avatar: m?.avatar ?? null, tripId: trip.id, tripName: trip.name, text, at, ...more });
    };
    for (const m of messages) add('message', m.id, m.authorUid, m.createdAt, `“${m.text}”`);
    for (const p of posts) add(p.kind, p.id, p.authorUid, p.createdAt, postText(p));
    for (const e of expenses) add('expense', e.id, e.payerUid, e.createdAt, `paid for ${e.description}`, { refId: e.id });
    const mine = new Map(posts.filter((p) => p.authorUid === myUid).map((p) => [p.id, p]));
    for (const m of members) {
      if (m.status !== 'active') continue;
      if (m.role !== 'organizer') add('joined', m.uid, m.uid, m.joinedAt, `joined ${trip.name}`);
      for (const [key, at] of Object.entries(likesOf(m))) {
        const post = mine.get(key);
        if (key === TRIP_LIKE) add('loved', `${m.uid}:${key}`, m.uid, at, `loved ${trip.name}`, { tripLove: true });
        else if (post) add('loved', `${m.uid}:${key}`, m.uid, at, `loved your ${POST_WORD[post.kind]}`);
      }
    }
  }
  return out.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id)).slice(0, ACTIVITY_MAX);
}

export function unseenCount(list: Activity[], seenAt: number): number {
  return list.filter((a) => a.at > seenAt).length;
}

/** The last time anyone did anything on this trip. */
export function lastActive({ trip, members, messages, posts, expenses }: TripBundle): number {
  return Math.max(trip.createdAt, ...members.map((m) => m.joinedAt), ...[...messages, ...posts, ...expenses].map((d) => d.createdAt));
}

/* ───────────────────────────── Hearts ───────────────────────────── */

/** A member's hearts, with anything malformed dropped (it came over the network). */
function likesOf(m: Member): Record<string, number> {
  const raw = m.likes;
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).filter(([, at]) => Number.isFinite(at)));
}

/** My hearts with one turned on or off. Keeps the newest 300 (and always the trip's own). */
export function setLike(likes: Record<string, number> | undefined, key: string, on: boolean, now: number): Record<string, number> {
  const rest = Object.entries(likes ?? {}).filter(([k]) => k !== key);
  if (!on) return Object.fromEntries(rest);
  const all: [string, number][] = [...rest, [key, now]];
  if (all.length <= LIKES_MAX) return Object.fromEntries(all);
  const order = (e: [string, number]) => (e[0] === TRIP_LIKE ? Infinity : e[1]);
  return Object.fromEntries(all.sort((a, b) => order(b) - order(a)).slice(0, LIKES_MAX));
}

/** Everyone still on the trip who loved it (or one of its stories), first to last. */
export function likersOf(members: Member[], key: string): Member[] {
  return members
    .filter((m) => m.status === 'active' && likesOf(m)[key] !== undefined)
    .sort((a, b) => likesOf(a)[key] - likesOf(b)[key]);
}

/** "Loved by you and 2 others". Null when nobody has yet. */
export function lovedLine(likers: Member[], myUid: string): string | null {
  if (likers.length === 0) return null;
  const mine = likers.some((m) => m.uid === myUid);
  const names = [...(mine ? ['you'] : []), ...likers.filter((m) => m.uid !== myUid).map((m) => firstName(m.displayName))];
  if (names.length === 1) return `Loved by ${names[0]}`;
  if (names.length === 2) return `Loved by ${names[0]} and ${names[1]}`;
  return `Loved by ${names[0]} and ${names.length - 1} others`;
}

/* ───────────────────────────── The ask bar ───────────────────────────── */

export type AskOption =
  | { kind: 'link'; url: string; platform: SocialPlatform }
  | { kind: 'badLink'; error: string }
  | { kind: 'trip'; tripId: string; name: string }
  | { kind: 'join'; code: string }
  | { kind: 'plan'; place: string };

/**
 * What the words in Home's bar could mean, best guess first: a link to save, one of my trips, an
 * invite code, or somewhere new to go. Every guess is offered as a row, so nothing is a surprise.
 */
export function askOptions(input: string, trips: Pick<Trip, 'id' | 'name' | 'destination'>[]): AskOption[] {
  const text = input.trim();
  if (Array.from(text).length < 2) return [];
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(text)) {
    const link = parseImportUrl(text);
    return [link.ok ? { kind: 'link', url: link.url, platform: link.platform } : { kind: 'badLink', error: link.error }];
  }
  const q = text.toLowerCase();
  const mine = trips
    .filter((t) => `${t.name} ${t.destination}`.toLowerCase().includes(q))
    .slice(0, 3)
    .map((t): AskOption => ({ kind: 'trip', tripId: t.id, name: t.name }));
  const code = normalizeInviteCode(text);
  const join: AskOption[] = isValidInviteCode(code) ? [{ kind: 'join', code }] : [];
  // A digit or a dash means it can only be a code; "Sydney" could be either.
  if (join.length > 0 && /[\d-]/.test(text)) return [...mine, ...join];
  const plan: AskOption[] = /\p{L}{2}/u.test(text) ? [{ kind: 'plan', place: text.slice(0, 60) }] : [];
  return [...mine, ...plan, ...join];
}
