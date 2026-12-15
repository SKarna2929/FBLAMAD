import type {
  AvatarConfig,
  ChecklistItem,
  ComfortZone,
  Decision,
  Doc,
  Expense,
  Invite,
  ItineraryItem,
  Member,
  Message,
  Payment,
  PublishedNeeds,
  StoryItem,
  Swipe,
  SwipeCard,
  SwipeDecision,
  Trip,
  Veto,
} from '@/models';
import { createRng, CREW_PRESETS } from '@/logic/avatar';
import { starterTemplate } from '@/logic/checklist';
import { addDays, isoFromEpoch, timeToMin } from '@/logic/dates';
import { splitEqual, splitItemized } from '@/logic/splitter';
import { DEFAULT_BURN } from '@/logic/tripBurn';
import { catalogFor } from '@/data/catalog';
import { paths } from '@/data/paths';

/**
 * Demo seed: four sample trips — one in each lifecycle stage — with dates relative to "now",
 * so "Ongoing" is always ongoing on demo day. Pure function → unit-tested (every seeded item
 * passes the itinerary validators, exactly one trip per stage).
 *
 * Sample trips use FIXED ids, so two phones in demo mode hold identical trips (a scanned receipt
 * QR from one phone resolves on the other with no network), and a second demo traveler on the
 * same phone joins the existing sample trips instead of duplicating them.
 */

export interface SeedUser {
  uid: string;
  displayName: string;
  avatar: AvatarConfig;
}

export interface SeedRow {
  path: string;
  data: Doc;
}

export const SAMPLE_TRIP_IDS = {
  dream: 'sample-cappadocia',
  plan: 'sample-rome',
  go: 'sample-kyoto',
  remember: 'sample-amalfi',
} as const;

export const SAMPLE_CODES = {
  dream: 'CAPPA2',
  plan: 'RMEX26',
  go: 'KYTQ27',
  remember: 'AMALF3',
} as const;

const CREW = CREW_PRESETS.slice(0, 6).map((p, i) => ({
  uid: `crew-${p.name.toLowerCase()}`,
  displayName: p.name,
  avatar: p.avatar,
  index: i,
}));
const [MAYA, LEO, AISHA, KENJI, ZURI, OMAR] = CREW;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Local instant for a day + "HH:mm". */
function at(day: string, time: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const min = timeToMin(time);
  return new Date(y, m - 1, d, Math.floor(min / 60), min % 60).getTime();
}

export function buildSeed(me: SeedUser, now: number): SeedRow[] {
  const today = isoFromEpoch(now);
  const rows: SeedRow[] = [];
  const put: Put = (path, data) => {
    rows.push({ path, data });
  };

  const member = (tripId: string, u: { uid: string; displayName: string; avatar: AvatarConfig }, role: Member['role'], joinedAt: number): void =>
    put(paths.doc(tripId, 'members', u.uid), {
      id: u.uid,
      uid: u.uid,
      displayName: u.displayName,
      avatar: u.avatar,
      role,
      status: 'active',
      joinedAt,
      updatedAt: joinedAt,
    } satisfies Member);

  /* ═══════════════════════ DREAM — Cappadocia ═══════════════════════ */
  {
    const id = SAMPLE_TRIP_IDS.dream;
    const start = addDays(today, 38);
    const crew = [MAYA, LEO, AISHA, KENJI];
    const uids = [me.uid, ...crew.map((c) => c.uid)];
    const trip: Trip = {
      id,
      name: 'Cappadocia sunrise',
      destination: 'Cappadocia, Türkiye',
      destinationKey: 'cappadocia',
      coverKey: 'cappadocia',
      startDate: start,
      endDate: addDays(start, 4),
      organizerUid: me.uid,
      memberUids: uids,
      inviteCode: SAMPLE_CODES.dream,
      currency: 'USD',
      stageOverride: null,
      deckClosedAt: null,
      pinnedMessageId: null,
      burn: DEFAULT_BURN,
      createdAt: now - 6 * DAY,
      updatedAt: now - 6 * DAY,
    };
    put(paths.trip(id), trip);
    put(paths.invite(trip.inviteCode), { id: trip.inviteCode, tripId: id, updatedAt: trip.createdAt } satisfies Invite);
    member(id, me, 'organizer', trip.createdAt);
    crew.forEach((c, i) => member(id, c, 'traveler', trip.createdAt + (i + 1) * HOUR));

    const cards = deck(id, 'cappadocia', me.uid, trip.createdAt);
    cards.forEach((c) => put(paths.doc(id, 'cards', c.id), c));
    // Maya, Leo and Aisha have finished; Kenji has gone quiet halfway (a ghost in the making).
    swipeAll(id, cards, MAYA.uid, 11, trip.createdAt, put, { 0: 'must', 5: 'yes' });
    swipeAll(id, cards, LEO.uid, 22, trip.createdAt, put, { 0: 'yes', 7: 'must', 5: 'no' });
    swipeAll(id, cards, AISHA.uid, 33, trip.createdAt, put, { 0: 'yes', 1: 'must', 5: 'no' });
    swipeAll(id, cards.slice(0, 5), KENJI.uid, 44, trip.createdAt, put, { 0: 'yes' });
    put(paths.doc(id, 'vetoes', `${AISHA.uid}_1`), {
      id: `${AISHA.uid}_1`,
      tripId: id,
      uid: AISHA.uid,
      slot: 1,
      cardId: cards[5].id,
      reason: 'Late nights + loud music aren’t my thing',
      at: trip.createdAt + 2 * DAY,
      updatedAt: trip.createdAt + 2 * DAY,
    } satisfies Veto);

    put(paths.comfort(id), { id: 'comfort', minTier: 2, epoch: 1, publishedCount: 3, updatedAt: now - 3 * DAY } satisfies ComfortZone);
    put(paths.doc(id, 'decisions', `${id}-deck`), {
      id: `${id}-deck`,
      tripId: id,
      title: 'Finish swiping the deck',
      subject: { type: 'deck', refId: id },
      deadlineAt: now + 2 * DAY + 3 * HOUR,
      warningMs: 12 * HOUR,
      lockedAt: null,
      reopenCount: 0,
      createdBy: me.uid,
      createdAt: trip.createdAt,
      updatedAt: trip.createdAt,
    } satisfies Decision);
    put(paths.doc(id, 'needs', 'anon-k7'), { id: 'anon-k7', flags: ['limited-mobility'], displayName: null, updatedAt: now - 2 * DAY } satisfies PublishedNeeds);
    put(paths.doc(id, 'needs', AISHA.uid), { id: AISHA.uid, flags: ['halal', 'no-alcohol'], displayName: AISHA.displayName, updatedAt: now - 2 * DAY } satisfies PublishedNeeds);
    messages(id, put, [
      [MAYA.uid, 'The balloon card is non-negotiable 🎈 who’s with me?', now - 3 * DAY],
      [LEO.uid, 'Swiped everything! Vetoes are wild this time 😂', now - 2 * DAY],
    ]);
  }

  /* ═══════════════════════ PLAN — Rome ═══════════════════════ */
  {
    const id = SAMPLE_TRIP_IDS.plan;
    const start = addDays(today, 10);
    const end = addDays(start, 4);
    const crew = [MAYA, LEO, ZURI];
    const uids = [me.uid, ...crew.map((c) => c.uid)];
    const created = now - 14 * DAY;
    const trip: Trip = {
      id,
      name: 'Rome with the crew',
      destination: 'Rome, Italy',
      destinationKey: 'rome',
      coverKey: 'rome',
      startDate: start,
      endDate: end,
      organizerUid: me.uid,
      memberUids: uids,
      inviteCode: SAMPLE_CODES.plan,
      currency: 'USD',
      stageOverride: null,
      deckClosedAt: now - 2 * DAY,
      pinnedMessageId: `${id}-msg-pin`,
      burn: DEFAULT_BURN,
      createdAt: created,
      updatedAt: now - 2 * DAY,
    };
    put(paths.trip(id), trip);
    put(paths.invite(trip.inviteCode), { id: trip.inviteCode, tripId: id, updatedAt: created } satisfies Invite);
    member(id, me, 'organizer', created);
    crew.forEach((c, i) => member(id, c, 'traveler', created + (i + 1) * HOUR));

    const cards = deck(id, 'rome', me.uid, created);
    cards.forEach((c) => put(paths.doc(id, 'cards', c.id), c));
    swipeAll(id, cards, me.uid, 1, created, put, { 0: 'must', 1: 'yes', 2: 'yes', 11: 'yes' });
    swipeAll(id, cards, MAYA.uid, 2, created, put, { 0: 'yes', 1: 'yes', 2: 'must', 11: 'yes' });
    swipeAll(id, cards, LEO.uid, 3, created, put, { 0: 'yes', 1: 'yes', 6: 'must', 11: 'yes' });
    swipeAll(id, cards, ZURI.uid, 4, created, put, { 1: 'must', 2: 'no', 11: 'no' });

    const d = (n: number) => addDays(start, n);
    const card = (i: number) => cards[i];
    const items: ItineraryItem[] = [
      item(id, 'hotel', me.uid, created, {
        title: 'Hotel Campo de’ Fiori',
        emoji: '🏨',
        kind: 'lodging',
        status: 'confirmed',
        day: d(0),
        endDay: end,
        startTime: '15:00',
        durationMin: 30,
        location: { name: 'Campo de’ Fiori', lat: 41.8956, lng: 12.4722 },
        estCostCents: 160_000,
        costModel: 'shared',
        details: {
          confirmationCode: 'RMX-48213',
          address: 'Via del Biscione 6, 00186 Roma',
          checkInTime: '15:00',
          checkOutTime: '11:00',
          provider: 'Booked direct',
        },
      }),
      fromCard(id, card(7), me.uid, created, { day: d(0), startTime: '16:30' }),
      fromCard(id, card(2), me.uid, created, { day: d(0), startTime: '19:30' }),
      fromCard(id, card(1), me.uid, created, { day: d(1), startTime: '08:30' }),
      fromCard(id, card(0), me.uid, created, { day: d(1), startTime: '14:00', travelMode: 'transit' }),
      fromCard(id, card(8), me.uid, created, { day: d(1), startTime: '19:30' }),
      fromCard(id, card(3), me.uid, created, { day: d(2), startTime: '10:00' }),
      fromCard(id, card(4), me.uid, created, { day: d(2), startTime: '16:00', travelMode: 'transit' }),
      fromCard(id, card(11), me.uid, created, {
        day: d(3),
        startTime: '11:00',
        travelMode: 'transit',
        decisionId: `${id}-villa`,
        rsvp: { [me.uid]: 'in', [MAYA.uid]: 'in', [LEO.uid]: 'in' },
      }),
      fromCard(id, card(5), me.uid, created, { status: 'proposed' }),
      fromCard(id, card(9), me.uid, created, { status: 'proposed' }),
    ];
    items.forEach((i) => put(paths.doc(id, 'items', i.id), i));

    // The Ghost Prevention demo: Zuri hasn't answered; when this expires the villa per-head
    // cost rises from $150 to $200 on every phone.
    put(paths.doc(id, 'decisions', `${id}-villa`), {
      id: `${id}-villa`,
      tripId: id,
      title: 'Villa pool day — are you in?',
      subject: { type: 'item', refId: items[8].id },
      deadlineAt: now + 90_000,
      warningMs: 45_000,
      lockedAt: null,
      reopenCount: 0,
      createdBy: me.uid,
      createdAt: now - DAY,
      updatedAt: now - DAY,
    } satisfies Decision);

    put(paths.comfort(id), { id: 'comfort', minTier: 2, epoch: 1, publishedCount: 4, updatedAt: now - 5 * DAY } satisfies ComfortZone);
    put(paths.doc(id, 'needs', ZURI.uid), { id: ZURI.uid, flags: ['vegetarian'], displayName: ZURI.displayName, updatedAt: now - 5 * DAY } satisfies PublishedNeeds);

    expense(id, put, {
      key: 'deposit',
      description: 'Hotel deposit',
      emoji: '🏨',
      amountCents: 80_000,
      payerUid: me.uid,
      participantUids: uids,
      createdAt: now - 9 * DAY,
    });
    expense(id, put, {
      key: 'vatican',
      description: 'Vatican tickets',
      emoji: '🎟️',
      amountCents: 14_000,
      payerUid: MAYA.uid,
      participantUids: uids,
      createdAt: now - 6 * DAY,
    });

    put(paths.doc(id, 'messages', `${id}-msg-pin`), {
      id: `${id}-msg-pin`,
      tripId: id,
      authorUid: me.uid,
      text: 'Meet at Termini 08:00 on day 2 — Vatican tickets are timed!',
      createdAt: now - 2 * DAY,
      updatedAt: now - 2 * DAY,
    } satisfies Message);
    messages(id, put, [
      [LEO.uid, 'Flights booked! Landing at FCO 10:40 on day one ✈️', now - 4 * DAY],
      [MAYA.uid, 'Who’s bringing the portable charger?', now - 3 * DAY],
      [ZURI.uid, 'Me! Also found a veggie supplì place near the hotel 🌱', now - 3 * DAY + HOUR],
    ]);
    checklist(id, put, 5, 'rome', created, {
      'First-aid kit': [MAYA.uid, false],
      'Phone chargers + power bank': [ZURI.uid, true],
      'Passports / ID': [null, true],
      'Book airport transfer': [me.uid, false],
    });
  }

  /* ═══════════════════════ GO — Kyoto ═══════════════════════ */
  {
    const id = SAMPLE_TRIP_IDS.go;
    const start = addDays(today, -1);
    const end = addDays(start, 5);
    const crew = [LEO, KENJI, ZURI, AISHA, MAYA];
    const uids = [LEO.uid, me.uid, KENJI.uid, ZURI.uid, AISHA.uid, MAYA.uid];
    const created = now - 30 * DAY;
    const trip: Trip = {
      id,
      name: 'Kyoto in bloom',
      destination: 'Kyoto, Japan',
      destinationKey: 'kyoto',
      coverKey: 'kyoto',
      startDate: start,
      endDate: end,
      organizerUid: LEO.uid,
      memberUids: uids,
      inviteCode: SAMPLE_CODES.go,
      currency: 'USD',
      stageOverride: null,
      deckClosedAt: now - 12 * DAY,
      pinnedMessageId: `${id}-msg-pin`,
      burn: DEFAULT_BURN,
      createdAt: created,
      updatedAt: now - 12 * DAY,
    };
    put(paths.trip(id), trip);
    put(paths.invite(trip.inviteCode), { id: trip.inviteCode, tripId: id, updatedAt: created } satisfies Invite);
    member(id, LEO, 'organizer', created);
    member(id, me, 'traveler', created + HOUR);
    crew.slice(1).forEach((c, i) => member(id, c, 'traveler', created + (i + 2) * HOUR));

    const cards = deck(id, 'kyoto', LEO.uid, created);
    cards.forEach((c) => put(paths.doc(id, 'cards', c.id), c));
    uids.forEach((u, i) => swipeAll(id, cards, u, 100 + i, created, put, { 0: 'yes', 5: 'yes', 4: 'yes', 11: 'yes' }));

    const d = (n: number) => addDays(start, n);
    const c = (i: number) => cards[i];
    const items: ItineraryItem[] = [
      item(id, 'machiya', LEO.uid, created, {
        title: 'Machiya townhouse',
        emoji: '🏡',
        kind: 'lodging',
        status: 'confirmed',
        day: d(0),
        endDay: end,
        startTime: '15:00',
        durationMin: 30,
        location: { name: 'Higashiyama', lat: 34.9985, lng: 135.7805 },
        estCostCents: 180_000,
        costModel: 'shared',
        details: { confirmationCode: 'KYT-77105', address: '2-chōme Higashiyama-ku, Kyōto', checkInTime: '15:00', checkOutTime: '10:00', provider: 'Machiya stays' },
      }),
      fromCard(id, c(2), LEO.uid, created, { day: d(0), startTime: '16:30', travelMode: 'transit' }),
      fromCard(id, c(11), LEO.uid, created, { day: d(0), startTime: '19:30', travelMode: 'transit' }),
      fromCard(id, c(0), LEO.uid, created, { day: d(1), startTime: '07:00', travelMode: 'transit' }),
      fromCard(id, c(3), LEO.uid, created, { day: d(1), startTime: '11:00', travelMode: 'transit' }),
      fromCard(id, c(8), LEO.uid, created, { day: d(1), startTime: '14:00', travelMode: 'transit' }),
      fromCard(id, c(4), LEO.uid, created, { day: d(1), startTime: '16:30' }),
      fromCard(id, c(5), LEO.uid, created, { day: d(1), startTime: '19:00' }),
      item(id, 'ramen2', LEO.uid, created, { title: 'Late ramen run', emoji: '🍜', kind: 'food', status: 'confirmed', day: d(1), startTime: '21:00', durationMin: 60, location: c(11).location, estCostCents: 1_500, costModel: 'perPerson' }),
      fromCard(id, c(1), LEO.uid, created, { day: d(2), startTime: '09:00', travelMode: 'transit' }),
      fromCard(id, c(6), LEO.uid, created, { day: d(2), startTime: '18:30', travelMode: 'transit' }),
      fromCard(id, c(10), LEO.uid, created, { day: d(3), startTime: '10:00', travelMode: 'transit' }),
      fromCard(id, c(7), LEO.uid, created, { day: d(4), startTime: '15:00', travelMode: 'transit' }),
    ];
    items.forEach((i) => put(paths.doc(id, 'items', i.id), i));

    put(paths.comfort(id), { id: 'comfort', minTier: 3, epoch: 1, publishedCount: 6, updatedAt: created + 3 * DAY } satisfies ComfortZone);

    expense(id, put, { key: 'stay', description: 'Machiya townhouse', emoji: '🏡', amountCents: 180_000, payerUid: LEO.uid, participantUids: uids, createdAt: at(d(0), '15:10') });
    expense(id, put, { key: 'nishiki', description: 'Nishiki snacks', emoji: '🍢', amountCents: 9_600, payerUid: me.uid, participantUids: [me.uid, KENJI.uid, ZURI.uid, MAYA.uid], createdAt: Math.min(now - 60_000, at(d(1), '12:20')), category: 'food' });
    expense(id, put, { key: 'taxi', description: 'Taxi to Fushimi', emoji: '🚕', amountCents: 4_200, payerUid: KENJI.uid, participantUids: [KENJI.uid, me.uid, AISHA.uid], createdAt: Math.min(now - 120_000, at(d(1), '06:40')) });
    const dinnerLines = [
      { label: 'Ramen ×3', cents: 4_500, uids: [AISHA.uid, LEO.uid, ZURI.uid] },
      { label: 'Gyoza', cents: 1_200, uids: [AISHA.uid, LEO.uid] },
      { label: 'Matcha soft-serve', cents: 900, uids: [ZURI.uid] },
    ];
    put(paths.doc(id, 'expenses', `${id}-exp-dinner`), {
      id: `${id}-exp-dinner`,
      tripId: id,
      description: 'Ramen dinner (itemized)',
      emoji: '🍜',
      amountCents: 7_260,
      payerUid: AISHA.uid,
      splitMode: 'itemized',
      participantUids: [AISHA.uid, LEO.uid, ZURI.uid],
      lines: dinnerLines,
      splitCents: splitItemized(7_260, dinnerLines),
      category: 'food',
      day: d(0),
      open: false,
      joinKey: null,
      createdAt: at(d(0), '21:30'),
      updatedAt: at(d(0), '21:30'),
    } satisfies Expense);
    // Open bill: any phone in the trip can show its QR; another phone scans to join the split.
    put(paths.doc(id, 'expenses', `${id}-exp-matcha`), {
      id: `${id}-exp-matcha`,
      tripId: id,
      description: 'Matcha café',
      emoji: '🍵',
      amountCents: 5_400,
      payerUid: MAYA.uid,
      splitMode: 'equal',
      participantUids: [MAYA.uid],
      splitCents: { [MAYA.uid]: 5_400 },
      category: 'food',
      day: today,
      open: true,
      joinKey: 'matchaJoinKey2026',
      createdAt: now - 20 * 60_000,
      updatedAt: now - 20 * 60_000,
    } satisfies Expense);

    put(paths.doc(id, 'messages', `${id}-msg-pin`), {
      id: `${id}-msg-pin`,
      tripId: id,
      authorUid: LEO.uid,
      text: 'Regroup at the machiya by 18:00 — tea ceremony is 16:30 sharp 🍵',
      createdAt: now - 3 * HOUR,
      updatedAt: now - 3 * HOUR,
    } satisfies Message);
    messages(id, put, [
      [KENJI.uid, 'Fushimi at 7 was SO worth it. Zero crowds.', now - 2 * HOUR],
      [AISHA.uid, 'Itemized last night’s ramen — check Budget 👀', now - 90 * 60_000],
    ]);
    checklist(id, put, 6, 'kyoto', created, { 'First-aid kit': [MAYA.uid, true], 'Transit cards / passes': [me.uid, true] }, true);

    const posts: Omit<StoryItem, 'tripId' | 'updatedAt' | 'createdAt'>[] = [
      { id: `${id}-p1`, authorUid: LEO.uid, kind: 'photo', takenAt: at(d(0), '17:05'), day: d(0), caption: 'Golden hour at the Golden Pavilion', placeName: 'Kinkaku-ji', coverKey: 'kyoto' },
      { id: `${id}-p2`, authorUid: me.uid, kind: 'checkin', takenAt: at(d(0), '19:40'), day: d(0), caption: 'First ramen of the trip', placeName: 'Pontocho Alley', location: { name: 'Pontocho Alley', lat: 35.0063, lng: 135.7712 } },
      { id: `${id}-p3`, authorUid: KENJI.uid, kind: 'note', takenAt: at(d(0), '22:10'), day: d(0), caption: 'Note to self: vending-machine hot corn soup is elite.' },
    ];
    posts.forEach((p) => put(paths.doc(id, 'posts', p.id), { ...p, tripId: id, createdAt: p.takenAt, updatedAt: p.takenAt } as StoryItem));
  }

  /* ═══════════════════════ REMEMBER — Amalfi ═══════════════════════ */
  {
    const id = SAMPLE_TRIP_IDS.remember;
    const end = addDays(today, -3);
    const start = addDays(end, -5);
    const crew = [MAYA, LEO, AISHA, OMAR];
    const uids = [me.uid, ...crew.map((c) => c.uid)];
    const created = now - 60 * DAY;
    const trip: Trip = {
      id,
      name: 'Amalfi Coast summer',
      destination: 'Amalfi Coast, Italy',
      destinationKey: 'amalfi',
      coverKey: 'amalfi',
      startDate: start,
      endDate: end,
      organizerUid: me.uid,
      memberUids: uids,
      inviteCode: SAMPLE_CODES.remember,
      currency: 'USD',
      stageOverride: null,
      deckClosedAt: created + 10 * DAY,
      pinnedMessageId: null,
      burn: { locationAfterDays: 9, personalAfterDays: 30, keepStoryBoard: true },
      createdAt: created,
      updatedAt: created + 10 * DAY,
    };
    put(paths.trip(id), trip);
    put(paths.invite(trip.inviteCode), { id: trip.inviteCode, tripId: id, updatedAt: created } satisfies Invite);
    member(id, me, 'organizer', created);
    crew.forEach((c, i) => member(id, c, 'traveler', created + (i + 1) * HOUR));

    const cards = deck(id, 'amalfi', me.uid, created);
    cards.forEach((c) => put(paths.doc(id, 'cards', c.id), c));
    uids.forEach((u, i) => swipeAll(id, cards, u, 200 + i, created, put, { 0: 'yes', 3: 'yes', 5: 'yes' }));

    const d = (n: number) => addDays(start, n);
    const items: ItineraryItem[] = [
      fromCard(id, cards[3], me.uid, created, { day: d(0), startTime: '13:00' }),
      fromCard(id, cards[0], me.uid, created, { day: d(1), startTime: '10:00' }),
      fromCard(id, cards[5], me.uid, created, { day: d(1), startTime: '19:30', travelMode: 'transit' }),
      fromCard(id, cards[1], me.uid, created, { day: d(2), startTime: '08:00' }),
      fromCard(id, cards[4], me.uid, created, { day: d(3), startTime: '11:00' }),
      fromCard(id, cards[7], me.uid, created, { day: d(4), startTime: '09:00', travelMode: 'transit' }),
    ];
    items.forEach((i) => put(paths.doc(id, 'items', i.id), i));

    expense(id, put, { key: 'boat', description: 'Private boat day', emoji: '🛥️', amountCents: 90_000, payerUid: me.uid, participantUids: uids, createdAt: at(d(1), '18:00') });
    expense(id, put, { key: 'dinner', description: 'Seafood dinner', emoji: '🦐', amountCents: 32_000, payerUid: MAYA.uid, participantUids: uids, createdAt: at(d(1), '22:00') });
    expense(id, put, { key: 'limoncello', description: 'Limoncello tasting', emoji: '🍋', amountCents: 6_000, payerUid: LEO.uid, participantUids: [LEO.uid, MAYA.uid, OMAR.uid], createdAt: at(d(2), '18:00') });
    expense(id, put, { key: 'ferry', description: 'Capri ferry', emoji: '⛴️', amountCents: 37_500, payerUid: OMAR.uid, participantUids: uids, createdAt: at(d(4), '08:30') });
    put(paths.doc(id, 'payments', `${id}-pay-1`), {
      id: `${id}-pay-1`,
      tripId: id,
      fromUid: AISHA.uid,
      toUid: me.uid,
      amountCents: 10_000,
      createdAt: now - 2 * DAY,
      updatedAt: now - 2 * DAY,
    } satisfies Payment);

    const posts: Omit<StoryItem, 'tripId' | 'updatedAt' | 'createdAt'>[] = [
      { id: `${id}-p1`, authorUid: MAYA.uid, kind: 'photo', takenAt: at(d(0), '18:40'), day: d(0), caption: 'First sunset. We made it 🧡', placeName: 'Positano', coverKey: 'amalfi', location: { name: 'Positano', lat: 40.6281, lng: 14.485 } },
      { id: `${id}-p2`, authorUid: me.uid, kind: 'checkin', takenAt: at(d(1), '10:05'), day: d(1), caption: 'Boat day!', placeName: 'Positano marina', location: { name: 'Positano marina', lat: 40.628, lng: 14.485 } },
      { id: `${id}-p3`, authorUid: LEO.uid, kind: 'photo', takenAt: at(d(1), '14:20'), day: d(1), caption: 'Grotto swim stop', placeName: 'Emerald Grotto', coverKey: 'maldives' },
      { id: `${id}-p4`, authorUid: AISHA.uid, kind: 'photo', takenAt: at(d(1), '20:15'), day: d(1), caption: 'Dinner on the water', placeName: 'Amalfi waterfront', coverKey: 'rome' },
      { id: `${id}-p5`, authorUid: OMAR.uid, kind: 'note', takenAt: at(d(2), '12:00'), day: d(2), caption: 'Path of the Gods: 1,700 steps. My legs have filed a complaint.' },
      { id: `${id}-p6`, authorUid: me.uid, kind: 'photo', takenAt: at(d(4), '16:30'), day: d(4), caption: 'Capri, finally', placeName: 'Capri', coverKey: 'amalfi' },
    ];
    posts.forEach((p) => put(paths.doc(id, 'posts', p.id), { ...p, tripId: id, createdAt: p.takenAt, updatedAt: p.takenAt } as StoryItem));
    messages(id, put, [
      [OMAR.uid, 'Already planning the next one. Same crew?', now - 2 * DAY],
      [MAYA.uid, 'Settle Up made this painless 🙌 send me the boat money whenever!', now - DAY],
    ]);
  }

  return rows;
}

/* ───────────────────────────── helpers ───────────────────────────── */

type Put = <T extends Doc>(path: string, data: T) => void;

function deck(tripId: string, key: Trip['destinationKey'], addedBy: string, createdAt: number): SwipeCard[] {
  return catalogFor(key).map((c, i) => ({
    id: `${tripId}-card-${i}`,
    tripId,
    ...c,
    source: { kind: 'catalog', addedBy },
    createdAt: createdAt + i,
    updatedAt: createdAt + i,
  }));
}

function swipeAll(
  tripId: string,
  cards: SwipeCard[],
  uid: string,
  seed: number,
  t0: number,
  put: Put,
  fixed: Record<number, SwipeDecision> = {},
): void {
  const rng = createRng(seed);
  cards.forEach((card) => {
    const index = Number(card.id.split('-card-')[1]);
    const r = rng();
    const decision: SwipeDecision = fixed[index] ?? (r < 0.12 ? 'must' : r < 0.6 ? 'yes' : 'no');
    const id = `${uid}_${card.id}`;
    put(paths.doc(tripId, 'swipes', id), { id, tripId, cardId: card.id, uid, decision, at: t0 + DAY + index, updatedAt: t0 + DAY + index } satisfies Swipe);
  });
}

function item(tripId: string, key: string, by: string, createdAt: number, fields: Partial<ItineraryItem> & Pick<ItineraryItem, 'title' | 'emoji' | 'kind' | 'durationMin'>): ItineraryItem {
  return {
    id: `${tripId}-item-${key}`,
    tripId,
    status: 'confirmed',
    day: null,
    startTime: null,
    rsvp: {},
    tags: [],
    proposedBy: by,
    createdAt,
    updatedAt: createdAt,
    travelMode: 'walk',
    ...fields,
  };
}

function fromCard(tripId: string, card: SwipeCard, by: string, createdAt: number, fields: Partial<ItineraryItem>): ItineraryItem {
  return item(tripId, card.id.split('-card-')[1], by, createdAt, {
    title: card.title,
    emoji: card.emoji,
    kind: card.category === 'food' ? 'food' : 'activity',
    durationMin: card.durationMin,
    location: card.location ?? null,
    estCostCents: card.estCostCents,
    costModel: card.costModel,
    tags: card.tags,
    cardId: card.id,
    ...fields,
  });
}

function expense(
  tripId: string,
  put: Put,
  e: { key: string; description: string; emoji: string; amountCents: number; payerUid: string; participantUids: string[]; createdAt: number; category?: Expense['category'] },
): void {
  const id = `${tripId}-exp-${e.key}`;
  put(paths.doc(tripId, 'expenses', id), {
    id,
    tripId,
    description: e.description,
    emoji: e.emoji,
    amountCents: e.amountCents,
    payerUid: e.payerUid,
    splitMode: 'equal',
    participantUids: e.participantUids,
    splitCents: splitEqual(e.amountCents, e.participantUids),
    category: e.category,
    day: isoFromEpoch(e.createdAt),
    open: false,
    joinKey: null,
    createdAt: e.createdAt,
    updatedAt: e.createdAt,
  } satisfies Expense);
}

function messages(tripId: string, put: Put, list: [string, string, number][]): void {
  list.forEach(([authorUid, text, createdAt], i) => {
    const id = `${tripId}-msg-${i}`;
    put(paths.doc(tripId, 'messages', id), { id, tripId, authorUid, text, createdAt, updatedAt: createdAt } satisfies Message);
  });
}

function checklist(
  tripId: string,
  put: Put,
  lengthDays: number,
  key: Trip['destinationKey'],
  createdAt: number,
  assign: Record<string, [string | null, boolean]>,
  mostlyDone = false,
): void {
  starterTemplate(lengthDays, key).forEach((t, i) => {
    const id = `${tripId}-chk-${i}`;
    const a = assign[t.text];
    put(paths.doc(tripId, 'checklist', id), {
      id,
      tripId,
      text: t.text,
      category: t.category,
      assigneeUid: a ? a[0] : null,
      done: a ? a[1] : mostlyDone && i % 3 !== 2,
      createdAt: createdAt + i,
      updatedAt: createdAt + i,
    } satisfies ChecklistItem);
  });
}
