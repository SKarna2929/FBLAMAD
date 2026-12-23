import { useMemo } from 'react';

import type {
  BlockedPerson,
  ChecklistItem,
  ComfortZone,
  Decision,
  Expense,
  ItineraryItem,
  Member,
  Message,
  Payment,
  PublishedNeeds,
  StoryItem,
  Swipe,
  SwipeCard,
  Trip,
  TripStage,
  Veto,
} from '@/models';
import { useCollection, useDoc, useNow } from '@/data/hooks';
import { paths, TripCollection } from '@/data/paths';
import { withoutBlocked } from '@/logic/blocking';
import { computeConsensus, ConsensusOutput } from '@/logic/consensus';
import { isoFromEpoch } from '@/logic/dates';
import { DecisionView, deriveDecisionState, respondedFor } from '@/logic/ghostPrevention';
import { deriveStage } from '@/logic/lifecycle';
import { aggregateNeeds, NeedSummary } from '@/logic/needs';
import { useMyUid } from './useTrips';

export interface TripData {
  trip: Trip;
  stage: TripStage;
  uid: string;
  isOrganizer: boolean;
  /** Active members, organizer first. */
  members: Member[];
  memberUids: string[];
  /** Includes people who left (for names on old expenses). */
  memberByUid: Map<string, Member>;
  cards: SwipeCard[];
  swipes: Swipe[];
  vetoes: Veto[];
  items: ItineraryItem[];
  decisions: Decision[];
  expenses: Expense[];
  payments: Payment[];
  /** Messages and posts from people I've blocked are already left out. */
  messages: Message[];
  checklist: ChecklistItem[];
  posts: StoryItem[];
  needs: PublishedNeeds[];
  comfort: ComfortZone | undefined;
}

function useTripCollection<T extends { id: string; updatedAt: number }>(tripId: string | null, c: TripCollection): T[] {
  return useCollection<T>(tripId ? paths.coll(tripId, c) : null);
}

/** Everything about one trip, live. Returns null until the trip exists and I'm a member. */
export function useTripData(tripId: string | null): TripData | null {
  const uid = useMyUid();
  const trip = useDoc<Trip>(tripId ? paths.trip(tripId) : null);
  const membersAll = useTripCollection<Member>(tripId, 'members');
  const cards = useTripCollection<SwipeCard>(tripId, 'cards');
  const swipes = useTripCollection<Swipe>(tripId, 'swipes');
  const vetoes = useTripCollection<Veto>(tripId, 'vetoes');
  const items = useTripCollection<ItineraryItem>(tripId, 'items');
  const decisions = useTripCollection<Decision>(tripId, 'decisions');
  const expenses = useTripCollection<Expense>(tripId, 'expenses');
  const payments = useTripCollection<Payment>(tripId, 'payments');
  const messages = useTripCollection<Message>(tripId, 'messages');
  const checklist = useTripCollection<ChecklistItem>(tripId, 'checklist');
  const posts = useTripCollection<StoryItem>(tripId, 'posts');
  const needs = useTripCollection<PublishedNeeds>(tripId, 'needs');
  const blocked = useCollection<BlockedPerson>(uid ? paths.blocks(uid) : null);
  const comfort = useDoc<ComfortZone>(tripId ? paths.comfort(tripId) : null);
  const today = isoFromEpoch(useNow(60_000));

  return useMemo(() => {
    if (!trip || !uid || !trip.memberUids.includes(uid)) return null;
    const members = membersAll
      .filter((m) => m.status === 'active' && trip.memberUids.includes(m.uid))
      .sort((a, b) => Number(b.uid === trip.organizerUid) - Number(a.uid === trip.organizerUid) || a.joinedAt - b.joinedAt);
    const confirmed = items.filter((i) => i.status === 'confirmed').length;
    return {
      trip,
      stage: deriveStage(trip, today, confirmed),
      uid,
      isOrganizer: trip.organizerUid === uid,
      members,
      memberUids: trip.memberUids,
      memberByUid: new Map(membersAll.map((m) => [m.uid, m])),
      cards,
      swipes,
      vetoes,
      items,
      decisions,
      expenses: [...expenses].sort((a, b) => b.createdAt - a.createdAt),
      payments,
      messages: [...withoutBlocked(messages, blocked)].sort((a, b) => a.createdAt - b.createdAt),
      checklist,
      posts: withoutBlocked(posts, blocked),
      needs,
      comfort,
    };
  }, [trip, uid, membersAll, cards, swipes, vetoes, items, decisions, expenses, payments, messages, checklist, posts, needs, blocked, comfort, today]);
}

/** Display name for a uid ("You" for me). */
export function nameOf(data: Pick<TripData, 'memberByUid' | 'uid'>, uid: string, youLabel = 'You'): string {
  if (uid === data.uid) return youLabel;
  return data.memberByUid.get(uid)?.displayName ?? 'Former traveler';
}

export interface DecisionEntry {
  decision: Decision;
  view: DecisionView;
}

/** Live decision states (re-derived every second for countdowns). */
export function useDecisions(data: TripData | null, tickMs = 1000): Map<string, DecisionEntry> {
  const now = useNow(tickMs);
  return useMemo(() => {
    const out = new Map<string, DecisionEntry>();
    if (!data) return out;
    const ctx = { memberUids: data.memberUids, cards: data.cards, swipes: data.swipes, items: data.items };
    for (const d of data.decisions) {
      out.set(d.id, { decision: d, view: deriveDecisionState(d, now, data.memberUids, respondedFor(d, ctx)) });
    }
    return out;
  }, [data, now]);
}

export function deckDecision(data: TripData, decisions: Map<string, DecisionEntry>): DecisionEntry | null {
  const d = data.decisions.find((x) => x.subject.type === 'deck');
  return d ? (decisions.get(d.id) ?? null) : null;
}

/** Consensus — after a deck deadline, silent members drop out of the denominator. */
export function useConsensus(data: TripData | null, decisions: Map<string, DecisionEntry>): ConsensusOutput | null {
  const deck = data ? deckDecision(data, decisions) : null;
  const optedOutKey = deck?.view.optedOutUids.join(',') ?? '';
  return useMemo(() => {
    if (!data) return null;
    const optedOut = optedOutKey ? optedOutKey.split(',') : [];
    return computeConsensus({
      cards: data.cards,
      swipes: data.swipes,
      vetoes: data.vetoes,
      memberUids: data.memberUids,
      denominatorUids: optedOut.length ? data.memberUids.filter((u) => !optedOut.includes(u)) : undefined,
    });
  }, [data, optedOutKey]);
}

export function useNeedsSummary(data: TripData | null): NeedSummary[] {
  return useMemo(() => (data ? aggregateNeeds(data.needs) : []), [data]);
}
