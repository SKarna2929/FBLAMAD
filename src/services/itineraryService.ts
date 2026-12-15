import type { Decision, ItineraryItem, Trip } from '@/models';
import { paths } from '@/data/paths';
import { getStore } from '@/data/session';
import { reopenDecision } from '@/logic/ghostPrevention';
import { isFlight, ScheduledItem } from '@/logic/schedule';
import { ActionError, me } from './me';
import { newId } from './ids';
import { Validator } from './validator';

/** Itinerary + decision writes. Validation runs here, at the boundary, before anything is stored. */

export type ItemDraft = Omit<ItineraryItem, 'id' | 'tripId' | 'createdAt' | 'updatedAt' | 'proposedBy' | 'rsvp'> &
  Partial<Pick<ItineraryItem, 'id' | 'rsvp' | 'proposedBy' | 'createdAt'>>;

/** Returns the first validation problem, or null. Used live by the editor and again on save. */
export function validateItem(trip: Trip, draft: ItemDraft, others: ItineraryItem[]): string | null {
  const title = Validator.sanitize(draft.title);
  const basic = Validator.shortText(title, 'Title') ?? Validator.longText(draft.notes, 'Notes');
  if (basic) return basic;
  if (draft.estCostCents != null && (!Number.isInteger(draft.estCostCents) || draft.estCostCents < 0)) return 'Cost must be $0 or more.';
  if (draft.status === 'proposed' && draft.day == null) return null; // an unscheduled idea
  if (isFlight(draft)) {
    // Fixed by the airline: no overlap or walking-time checks, a day of slack at each end.
    return Validator.flightDay(draft.day, trip) ?? Validator.clockTime(draft.startTime) ?? Validator.flightDuration(draft.durationMin);
  }
  if (draft.kind === 'lodging') {
    return Validator.lodgingRange(draft.day, draft.endDay, trip) ?? Validator.clockTime(draft.startTime);
  }
  const placement =
    Validator.itemWithinTrip(draft.day, trip) ?? Validator.clockTime(draft.startTime) ?? Validator.durationMin(draft.durationMin);
  if (placement) return placement;
  return Validator.itemPlacement({ ...draft, id: draft.id ?? '__new__', title } as ScheduledItem, others.filter((o) => o.id !== draft.id));
}

export function saveItem(trip: Trip, draft: ItemDraft, now = Date.now()): ItineraryItem {
  const store = getStore();
  const others = store.list<ItineraryItem>(paths.coll(trip.id, 'items'));
  const err = validateItem(trip, draft, others);
  if (err) throw new ActionError(err);
  const existing = draft.id ? store.get<ItineraryItem>(paths.doc(trip.id, 'items', draft.id)) : undefined;
  const item: ItineraryItem = {
    ...existing,
    ...draft,
    id: draft.id ?? newId(),
    tripId: trip.id,
    title: Validator.sanitize(draft.title),
    notes: draft.notes ? Validator.sanitize(draft.notes) : undefined,
    rsvp: draft.rsvp ?? existing?.rsvp ?? {},
    proposedBy: existing?.proposedBy ?? me().uid,
    createdAt: existing?.createdAt ?? now,
    updatedAt: Math.max(now, (existing?.updatedAt ?? 0) + 1),
  };
  store.set(paths.doc(trip.id, 'items', item.id), item);
  return item;
}

export function setItemStatus(trip: Trip, item: ItineraryItem, status: ItineraryItem['status']): void {
  getStore().update<ItineraryItem>(paths.doc(trip.id, 'items', item.id), { status });
}

export function deleteItem(trip: Trip, item: ItineraryItem): void {
  const uid = me().uid;
  if (item.proposedBy !== uid && trip.organizerUid !== uid) throw new ActionError('Only whoever added this (or the organizer) can delete it.');
  getStore().remove(paths.doc(trip.id, 'items', item.id));
}

export function rsvp(tripId: string, item: ItineraryItem, answer: 'in' | 'out' | null): void {
  const uid = me().uid;
  const next = { ...item.rsvp };
  if (answer) next[uid] = answer;
  else delete next[uid];
  getStore().update<ItineraryItem>(paths.doc(tripId, 'items', item.id), { rsvp: next });
}

export function createDecision(
  trip: Trip,
  subject: Decision['subject'],
  title: string,
  deadlineAt: number,
  warningMs: number,
  itemStartMs: number | null,
  now = Date.now(),
): Decision {
  const err =
    Validator.shortText(title, 'Question') ??
    Validator.deadlineInFuture(deadlineAt, now) ??
    Validator.warningFitsWindow(warningMs, deadlineAt, now) ??
    Validator.deadlineBeforeStart(deadlineAt, itemStartMs);
  if (err) throw new ActionError(err);
  const store = getStore();
  const decision: Decision = {
    id: newId(),
    tripId: trip.id,
    title: Validator.sanitize(title),
    subject,
    deadlineAt,
    warningMs,
    lockedAt: null,
    reopenCount: 0,
    createdBy: me().uid,
    createdAt: now,
    updatedAt: now,
  };
  store.batch(() => {
    store.set(paths.doc(trip.id, 'decisions', decision.id), decision);
    if (subject.type === 'item') store.update<ItineraryItem>(paths.doc(trip.id, 'items', subject.refId), { decisionId: decision.id });
  });
  return decision;
}

export function reopen(trip: Trip, decision: Decision, deadlineAt: number, now = Date.now()): void {
  if (trip.organizerUid !== me().uid) throw new ActionError('Only the organizer can reopen a decision.');
  const err = Validator.deadlineInFuture(deadlineAt, now);
  if (err) throw new ActionError(err);
  const next = reopenDecision(decision, deadlineAt, now);
  next.warningMs = Math.min(decision.warningMs, Math.floor((deadlineAt - now) / 2));
  getStore().set(paths.doc(trip.id, 'decisions', decision.id), next);
}

export function lockNow(trip: Trip, decision: Decision, now = Date.now()): void {
  if (trip.organizerUid !== me().uid) throw new ActionError('Only the organizer can lock a decision.');
  getStore().update<Decision>(paths.doc(trip.id, 'decisions', decision.id), { lockedAt: now });
}

export function deleteDecision(trip: Trip, decision: Decision): void {
  if (trip.organizerUid !== me().uid) throw new ActionError('Only the organizer can remove a deadline.');
  const store = getStore();
  store.batch(() => {
    store.remove(paths.doc(trip.id, 'decisions', decision.id));
    if (decision.subject.type === 'item') store.update<ItineraryItem>(paths.doc(trip.id, 'items', decision.subject.refId), { decisionId: null });
  });
}

/** Deadline `windowMs` from now; the warning starts in the last quarter (at least 30 s when possible). */
export function createDecisionWithin(trip: Trip, subject: Decision['subject'], title: string, windowMs: number, itemStartMs: number | null): Decision {
  const now = Date.now();
  const warningMs = Math.max(Math.floor(windowMs / 4), Math.min(30_000, Math.floor(windowMs / 2)));
  return createDecision(trip, subject, title, now + windowMs, warningMs, itemStartMs, now);
}
