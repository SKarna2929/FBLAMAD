import type { Decision, Expense, ItineraryItem, Swipe, SwipeCard, SwipeDecision, Trip } from '../src/models';
import { DEFAULT_BURN } from '../src/logic/tripBurn';
import { splitEqual } from '../src/logic/splitter';

/** Small builders so each test only states the fields it cares about. */

export function card(id: string, over: Partial<SwipeCard> = {}): SwipeCard {
  return {
    id,
    tripId: 't',
    title: id,
    category: 'sight',
    emoji: '⭐',
    estCostCents: 2_000,
    costModel: 'perPerson',
    durationMin: 60,
    location: null,
    tags: [],
    source: { kind: 'catalog', addedBy: 'a' },
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

export function swipe(uid: string, cardId: string, decision: SwipeDecision): Swipe {
  return { id: `${uid}_${cardId}`, tripId: 't', cardId, uid, decision, at: 0, updatedAt: 0 };
}

export function item(id: string, over: Partial<ItineraryItem> = {}): ItineraryItem {
  return {
    id,
    tripId: 't',
    title: id,
    emoji: '⭐',
    kind: 'activity',
    status: 'confirmed',
    day: '2026-04-20',
    startTime: '09:00',
    durationMin: 60,
    location: null,
    rsvp: {},
    tags: [],
    proposedBy: 'a',
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

export function expense(id: string, amountCents: number, payerUid: string, uids: string[], over: Partial<Expense> = {}): Expense {
  return {
    id,
    tripId: 't',
    description: id,
    emoji: '💸',
    amountCents,
    payerUid,
    splitMode: 'equal',
    participantUids: uids,
    splitCents: splitEqual(amountCents, uids),
    open: false,
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

export function trip(over: Partial<Trip> = {}): Trip {
  return {
    id: 't',
    name: 'Rome',
    destination: 'Rome',
    destinationKey: 'rome',
    coverKey: 'rome',
    startDate: '2026-04-20',
    endDate: '2026-04-25',
    organizerUid: 'a',
    memberUids: ['a', 'b', 'c'],
    inviteCode: 'ABCDEF',
    currency: 'USD',
    stageOverride: null,
    deckClosedAt: null,
    burn: DEFAULT_BURN,
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

export function decision(over: Partial<Decision> = {}): Decision {
  return {
    id: 'd',
    tripId: 't',
    title: 'Villa?',
    subject: { type: 'item', refId: 'villa' },
    deadlineAt: 10_000,
    warningMs: 2_000,
    lockedAt: null,
    reopenCount: 0,
    createdBy: 'a',
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

/** Real coordinates (Rome) for travel-time tests. */
export const ROME = {
  vatican: { name: 'Vatican Museums', lat: 41.9065, lng: 12.4536 },
  colosseum: { name: 'Colosseum', lat: 41.8902, lng: 12.4922 },
  pantheon: { name: 'Pantheon', lat: 41.8986, lng: 12.4769 },
  trevi: { name: 'Trevi Fountain', lat: 41.9009, lng: 12.4833 },
};
