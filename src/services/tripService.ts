import type { ComfortZone, CoverKey, Decision, DestinationKey, Invite, ItineraryItem, Member, Swipe, SwipeCard, Trip, TripBurnPolicy, TripPlace, Veto } from '@/models';
import { buildDeck } from '@/data/catalog';
import { paths } from '@/data/paths';
import { getStore, getSync, useDataStore } from '@/data/session';
import { starterTemplate } from '@/logic/checklist';
import { computeConsensus, isAccepted } from '@/logic/consensus';
import { emptyZone } from '@/logic/comfortZone';
import { addDays, diffDays, isoFromEpoch } from '@/logic/dates';
import { normalizeInviteCode } from '@/logic/inviteCode';
import type { Attraction } from '@/logic/places';
import { localIdeas } from '@/logic/places';
import { itemsFromConsensus } from '@/logic/schedule';
import { DEFAULT_BURN } from '@/logic/tripBurn';
import { ActionError, me } from './me';
import { newId, newInviteCode } from './ids';
import { Validator } from './validator';

/**
 * Trips, members and invites. Every write goes through the DocStore, so it shows up instantly,
 * survives restarts (SQLite) and syncs when online (outbox) — screens never wait on a network.
 */

export interface NewTrip {
  name: string;
  destination: string;
  destinationKey: DestinationKey;
  coverKey: CoverKey;
  startDate: string;
  endDate: string;
  /** The place picked in destination search (any place on Earth). */
  place?: TripPlace | null;
  /** Photo of that place, used as the cover when it loads. */
  coverUrl?: string | null;
  /** Real sights near the place (from Wikipedia) — becomes the swipe deck. */
  attractions?: Attraction[];
}

/** Real nearby places + a few local ideas → deck cards. */
export function attractionCards(attractions: Attraction[], destination: string, ctx: { tripId: string; addedBy: string; now: number }): SwipeCard[] {
  const center = attractions[0]?.location;
  const ideas = localIdeas(destination).map((i) => ({ ...i, location: center ? { name: destination } : null }));
  return [...attractions, ...ideas].map((a, i) => ({
    id: newId(),
    tripId: ctx.tripId,
    title: a.title,
    emoji: a.emoji,
    category: a.category,
    description: a.description,
    estCostCents: a.estCostCents,
    costModel: a.costModel,
    durationMin: a.durationMin,
    location: a.location,
    tags: a.tags,
    imageUrl: a.imageUrl,
    source: { kind: 'nearby' as const, addedBy: ctx.addedBy },
    createdAt: ctx.now + i,
    updatedAt: ctx.now + i,
  }));
}

export function isOrganizer(trip: Pick<Trip, 'organizerUid'>, uid: string): boolean {
  return trip.organizerUid === uid;
}

export function createTrip(input: NewTrip, now = Date.now()): Trip {
  const today = isoFromEpoch(now);
  const name = Validator.sanitize(input.name);
  const destination = Validator.sanitize(input.destination);
  const err = Validator.tripName(name) ?? Validator.destination(destination) ?? Validator.tripDates(input.startDate, input.endDate, today);
  if (err) throw new ActionError(err);

  const store = getStore();
  const user = me();
  const id = newId();
  let code = newInviteCode();
  while (store.get(paths.invite(code))) code = newInviteCode();

  const trip: Trip = {
    id,
    name,
    destination,
    destinationKey: input.destinationKey,
    coverKey: input.coverKey,
    coverUrl: input.coverUrl ?? null,
    place: input.place ?? null,
    startDate: input.startDate,
    endDate: input.endDate,
    organizerUid: user.uid,
    memberUids: [user.uid],
    inviteCode: code,
    currency: 'USD',
    stageOverride: null,
    deckClosedAt: null,
    pinnedMessageId: null,
    burn: DEFAULT_BURN,
    createdAt: now,
    updatedAt: now,
  };

  store.batch(() => {
    store.set(paths.trip(id), trip);
    store.set<Invite>(paths.invite(code), { id: code, tripId: id, updatedAt: now });
    store.set<Member>(paths.doc(id, 'members', user.uid), {
      id: user.uid,
      uid: user.uid,
      displayName: user.displayName,
      avatar: user.avatar,
      role: 'organizer',
      status: 'active',
      joinedAt: now,
      updatedAt: now,
    });
    const deck =
      input.destinationKey === 'other' && input.attractions && input.attractions.length >= 4
        ? attractionCards(input.attractions, destination, { tripId: id, addedBy: user.uid, now })
        : buildDeck(input.destinationKey, { tripId: id, addedBy: user.uid, now, newId });
    for (const card of deck) {
      store.set(paths.doc(id, 'cards', card.id), card);
    }
    store.set<ComfortZone>(paths.comfort(id), emptyZone(now));
    // Deck deadline: three days, or the evening before the trip if that's sooner.
    const deadline = Math.min(now + 3 * 86_400_000, localEvening(addDays(input.startDate, -1)));
    if (deadline > now + 3_600_000) {
      const decisionId = newId();
      store.set<Decision>(paths.doc(id, 'decisions', decisionId), {
        id: decisionId,
        tripId: id,
        title: 'Finish swiping the deck',
        subject: { type: 'deck', refId: id },
        deadlineAt: deadline,
        warningMs: Math.min(12 * 3_600_000, Math.floor((deadline - now) / 3)),
        lockedAt: null,
        reopenCount: 0,
        createdBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });
    }
    starterTemplate(diffDays(input.startDate, input.endDate) + 1, input.destinationKey).forEach((t, i) => {
      const cid = newId();
      store.set(paths.doc(id, 'checklist', cid), {
        id: cid,
        tripId: id,
        text: t.text,
        category: t.category,
        assigneeUid: null,
        done: false,
        createdAt: now + i,
        updatedAt: now + i,
      });
    });
  });
  return trip;
}

function localEvening(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 20, 0).getTime();
}

/** Join with a code. Demo mode looks the code up on this device; cloud mode asks the server. */
export async function joinTrip(rawCode: string): Promise<string> {
  const err = Validator.inviteCode(rawCode);
  if (err) throw new ActionError(err);
  const code = normalizeInviteCode(rawCode);
  const store = getStore();
  const user = me();
  const now = Date.now();
  const member: Member = {
    id: user.uid,
    uid: user.uid,
    displayName: user.displayName,
    avatar: user.avatar,
    role: 'traveler',
    status: 'active',
    joinedAt: now,
    updatedAt: now,
  };

  const sync = getSync();
  if (sync) {
    if (!useDataStore.getState().online) throw new ActionError('Joining needs an internet connection. Try again when you’re online.');
    try {
      const tripId = await sync.joinByCode(code, member);
      if (!tripId) throw new ActionError('No trip uses that code. Check it with your organizer.');
      return tripId;
    } catch (e) {
      if (e instanceof ActionError) throw e;
      throw new ActionError('Couldn’t join right now. Check the code and your connection.');
    }
  }

  const invite = store.get<Invite>(paths.invite(code));
  const trip = invite ? store.get<Trip>(paths.trip(invite.tripId)) : undefined;
  if (!trip) throw new ActionError('No trip uses that code. Check it with your organizer.');
  if (trip.memberUids.includes(user.uid)) return trip.id;
  store.batch(() => {
    store.set(paths.doc(trip.id, 'members', user.uid), member);
    store.update<Trip>(paths.trip(trip.id), { memberUids: [...trip.memberUids, user.uid] }, now);
  });
  return trip.id;
}

export function updateTrip(trip: Trip, patch: Partial<Pick<Trip, 'name' | 'destination' | 'coverKey' | 'startDate' | 'endDate' | 'stageOverride'>>): void {
  const user = me();
  if (!isOrganizer(trip, user.uid)) throw new ActionError('Only the organizer can edit trip details.');
  const next = { ...trip, ...patch };
  const err =
    Validator.tripName(next.name) ??
    Validator.destination(next.destination) ??
    Validator.tripDates(next.startDate, next.endDate, isoFromEpoch(Date.now()), false);
  if (err) throw new ActionError(err);
  getStore().update<Trip>(paths.trip(trip.id), {
    ...patch,
    name: Validator.sanitize(next.name),
    destination: Validator.sanitize(next.destination),
  });
}

export function updateBurnPolicy(trip: Trip, burn: TripBurnPolicy): void {
  if (!isOrganizer(trip, me().uid)) throw new ActionError('Only the organizer can change Trip Burn.');
  const err = Validator.burnPolicy(burn);
  if (err) throw new ActionError(err);
  getStore().update<Trip>(paths.trip(trip.id), { burn });
}

/** Organizer removes someone (or anyone leaves). The last organizer hands the role on. */
export function removeMember(trip: Trip, uid: string): void {
  const user = me();
  const self = uid === user.uid;
  if (!self && !isOrganizer(trip, user.uid)) throw new ActionError('Only the organizer can remove travelers.');
  const store = getStore();
  const remaining = trip.memberUids.filter((u) => u !== uid);
  if (remaining.length === 0) {
    deleteTrip(trip, true);
    return;
  }
  store.batch(() => {
    let organizerUid = trip.organizerUid;
    if (uid === trip.organizerUid) {
      const members = store.list<Member>(paths.coll(trip.id, 'members'));
      organizerUid = members.filter((m) => remaining.includes(m.uid)).sort((a, b) => a.joinedAt - b.joinedAt)[0]?.uid ?? remaining[0];
      store.update<Member>(paths.doc(trip.id, 'members', organizerUid), { role: 'organizer' });
    }
    store.update<Member>(paths.doc(trip.id, 'members', uid), { status: 'left', role: 'traveler' });
    store.update<Trip>(paths.trip(trip.id), { memberUids: remaining, organizerUid });
    // Their vetoes stop counting (consensus ignores non-members) but we also tidy them up.
    for (const v of store.list<Veto>(paths.coll(trip.id, 'vetoes')).filter((x) => x.uid === uid)) store.remove(paths.doc(trip.id, 'vetoes', v.id));
  });
}

export function deleteTrip(trip: Trip, force = false): void {
  if (!force && !isOrganizer(trip, me().uid)) throw new ActionError('Only the organizer can delete the trip.');
  const store = getStore();
  store.batch(() => {
    store.removeTree(paths.trip(trip.id));
    store.remove(paths.invite(trip.inviteCode));
  });
}

/**
 * Organizer closes the deck: matched and must-do cards become proposed itinerary items and the
 * trip moves from Dream to Plan.
 */
export function closeDeck(trip: Trip, now = Date.now()): number {
  const user = me();
  if (!isOrganizer(trip, user.uid)) throw new ActionError('Only the organizer can close the deck.');
  const store = getStore();
  const cards = store.list<SwipeCard>(paths.coll(trip.id, 'cards'));
  const swipes = store.list<Swipe>(paths.coll(trip.id, 'swipes'));
  const vetoes = store.list<Veto>(paths.coll(trip.id, 'vetoes'));
  const existing = store.list<ItineraryItem>(paths.coll(trip.id, 'items'));
  const { results } = computeConsensus({ cards, swipes, vetoes, memberUids: trip.memberUids });
  const created = itemsFromConsensus(results.filter((r) => isAccepted(r.status)), existing, { tripId: trip.id, uid: user.uid, now, newId });
  store.batch(() => {
    for (const i of created) store.set(paths.doc(trip.id, 'items', i.id), i);
    store.update<Trip>(paths.trip(trip.id), { deckClosedAt: now });
    for (const d of store.list<Decision>(paths.coll(trip.id, 'decisions'))) {
      if (d.subject.type === 'deck' && d.lockedAt == null) store.update<Decision>(paths.doc(trip.id, 'decisions', d.id), { lockedAt: now });
    }
  });
  return created.length;
}

export function reopenDeck(trip: Trip): void {
  if (!isOrganizer(trip, me().uid)) throw new ActionError('Only the organizer can reopen the deck.');
  getStore().update<Trip>(paths.trip(trip.id), { deckClosedAt: null, stageOverride: null });
}

/** Keep everyone's avatar and name fresh on trips after a profile edit. */
export function refreshMyMemberships(): void {
  const store = getStore();
  const user = me();
  store.batch(() => {
    for (const t of store.list<Trip>(paths.trips)) {
      if (!t.memberUids.includes(user.uid)) continue;
      const m = store.get<Member>(paths.doc(t.id, 'members', user.uid));
      if (m && (m.displayName !== user.displayName || JSON.stringify(m.avatar) !== JSON.stringify(user.avatar))) {
        store.update<Member>(paths.doc(t.id, 'members', user.uid), { displayName: user.displayName, avatar: user.avatar });
      }
    }
  });
}
