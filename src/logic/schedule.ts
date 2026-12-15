import type { Category, ItemKind, ItineraryItem, SwipeCard } from '@/models';
import type { ConsensusResult } from './consensus';
import { formatTime, minToTime, timeToMin } from './dates';
import { estimateTravel } from './geo';

/**
 * Day-by-day schedule rules. A day is a sequence of timed items; the schedule is "possible"
 * when no two items overlap and there is enough travel time between consecutive places.
 */

export type ScheduledItem = ItineraryItem & { day: string; startTime: string };

export function isScheduled(i: ItineraryItem): i is ScheduledItem {
  return i.status !== 'cancelled' && i.day != null && i.startTime != null;
}

/** A flight: a transport item tagged 'flight' (see logic/flightBooking). */
export function isFlight(i: Pick<ItineraryItem, 'kind' | 'tags'>): boolean {
  return i.kind === 'transport' && i.tags.includes('flight');
}

/**
 * Lodging spans nights, and a flight's times are fixed by the airline and may start somewhere
 * else entirely, so neither is part of the minute-by-minute sequence of a day: they are never
 * checked for overlaps or walking time.
 */
export function isSequenced(i: ItineraryItem): i is ScheduledItem {
  return isScheduled(i) && i.kind !== 'lodging' && !isFlight(i);
}

export function startMin(i: ScheduledItem): number {
  return timeToMin(i.startTime);
}

export function endMin(i: ScheduledItem): number {
  return timeToMin(i.startTime) + i.durationMin;
}

export function itemsForDay(items: ItineraryItem[], day: string): ScheduledItem[] {
  return items
    .filter((i): i is ScheduledItem => isScheduled(i) && (i.day === day || (i.kind === 'lodging' && !!i.endDay && i.day <= day && day <= i.endDay)))
    .sort((a, b) => sortKey(a) - sortKey(b) || a.createdAt - b.createdAt);
}

function sortKey(i: ScheduledItem): number {
  return i.kind === 'lodging' ? -1 : timeToMin(i.startTime);
}

export interface ScheduleIssue {
  type: 'overlap' | 'travel';
  itemId: string;
  otherId: string;
  day: string;
  message: string;
  needMin?: number;
  haveMin?: number;
}

function span(i: ScheduledItem): string {
  return `${formatTime(i.startTime)}–${formatTime(minToTime(endMin(i)))}`;
}

/** Problems between `next` and the item right before it. */
export function pairIssues(prev: ScheduledItem, next: ScheduledItem): ScheduleIssue[] {
  const issues: ScheduleIssue[] = [];
  const gap = startMin(next) - endMin(prev);
  if (gap < 0) {
    issues.push({
      type: 'overlap',
      itemId: next.id,
      otherId: prev.id,
      day: next.day,
      message: `Overlaps ${prev.title} (${span(prev)}).`,
    });
    return issues;
  }
  const travel = estimateTravel(prev.location, next.location, next.travelMode ?? 'walk');
  if (travel && travel.minutes > gap) {
    issues.push({
      type: 'travel',
      itemId: next.id,
      otherId: prev.id,
      day: next.day,
      needMin: travel.minutes,
      haveMin: gap,
      message: `Need ~${travel.minutes} min to get there from ${prev.title}, only ${gap} min free.`,
    });
  }
  return issues;
}

/** Every overlap and travel-time problem across the whole itinerary. */
export function findIssues(items: ItineraryItem[]): ScheduleIssue[] {
  const byDay = new Map<string, ScheduledItem[]>();
  for (const i of items) {
    if (!isSequenced(i)) continue;
    const list = byDay.get(i.day) ?? [];
    list.push(i);
    byDay.set(i.day, list);
  }
  const issues: ScheduleIssue[] = [];
  for (const list of byDay.values()) {
    list.sort((a, b) => startMin(a) - startMin(b) || a.createdAt - b.createdAt);
    for (let k = 1; k < list.length; k++) {
      // Compare against the latest-ending earlier item, so a long item can't hide an overlap.
      let prev = list[0];
      for (let j = 1; j < k; j++) if (endMin(list[j]) > endMin(prev)) prev = list[j];
      issues.push(...pairIssues(prev, list[k]));
    }
  }
  return issues;
}

/**
 * Checks a candidate placement against the rest of the day. Returns the first problem as a
 * screen-reader-friendly sentence, or null when it fits.
 */
export function checkPlacement(candidate: ScheduledItem, others: ItineraryItem[]): string | null {
  if (candidate.kind === 'lodging') return null;
  const day = others.filter((o): o is ScheduledItem => isSequenced(o) && o.day === candidate.day && o.id !== candidate.id);
  const s = startMin(candidate);
  const e = endMin(candidate);
  if (e > 24 * 60) return 'This runs past midnight. Shorten it or start earlier.';
  for (const o of day) {
    if (s < endMin(o) && startMin(o) < e) return `Overlaps ${o.title} (${span(o)}).`;
  }
  const before = day.filter((o) => endMin(o) <= s).sort((a, b) => endMin(b) - endMin(a))[0];
  const after = day.filter((o) => startMin(o) >= e).sort((a, b) => startMin(a) - startMin(b))[0];
  if (before) {
    const issue = pairIssues(before, candidate).find((i) => i.type === 'travel');
    if (issue) return issue.message;
  }
  if (after) {
    const travel = estimateTravel(candidate.location, after.location, after.travelMode ?? 'walk');
    const gap = startMin(after) - e;
    if (travel && travel.minutes > gap) {
      return `Need ~${travel.minutes} min to reach ${after.title} afterwards, only ${gap} min free.`;
    }
  }
  return null;
}

/** First start time between 09:00 and 22:00 where an item of this length fits. */
export function suggestSlot(items: ItineraryItem[], day: string, durationMin: number, draft: Partial<ItineraryItem> = {}): string | null {
  for (let t = 9 * 60; t + durationMin <= 22 * 60; t += 30) {
    const candidate = {
      id: draft.id ?? '__candidate__',
      kind: draft.kind ?? 'activity',
      location: draft.location ?? null,
      travelMode: draft.travelMode,
      title: draft.title ?? '',
      status: 'confirmed',
      day,
      startTime: minToTime(t),
      durationMin,
    } as ScheduledItem;
    if (!checkPlacement(candidate, items)) return minToTime(t);
  }
  return null;
}

export function kindForCategory(c: Category): ItemKind {
  return c === 'food' ? 'food' : 'activity';
}

/**
 * When the organizer closes the deck, every matched / must-do card becomes an unscheduled
 * "proposed" item (skipping cards that are already on the itinerary).
 */
export function itemsFromConsensus(
  accepted: ConsensusResult[],
  existing: ItineraryItem[],
  ctx: { tripId: string; uid: string; now: number; newId: () => string },
): ItineraryItem[] {
  const already = new Set(existing.map((i) => i.cardId).filter(Boolean));
  return accepted
    .filter((r) => !already.has(r.card.id))
    .map((r, k) => cardToItem(r.card, ctx, k, r.status === 'mustDo'));
}

export function cardToItem(
  card: SwipeCard,
  ctx: { tripId: string; uid: string; now: number; newId: () => string },
  offset = 0,
  mustDo = false,
): ItineraryItem {
  return {
    id: ctx.newId(),
    tripId: ctx.tripId,
    title: card.title,
    emoji: card.emoji,
    kind: kindForCategory(card.category),
    status: 'proposed',
    day: null,
    startTime: null,
    durationMin: card.durationMin,
    location: card.location ?? null,
    estCostCents: card.estCostCents,
    costModel: card.costModel,
    travelMode: 'walk',
    rsvp: {},
    tags: mustDo ? [...card.tags, 'must-do'] : card.tags,
    cardId: card.id,
    decisionId: null,
    proposedBy: ctx.uid,
    createdAt: ctx.now + offset,
    updatedAt: ctx.now + offset,
  };
}
