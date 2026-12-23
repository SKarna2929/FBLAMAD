import type { ChecklistItem, Member, Message, Trip } from '@/models';
import { paths } from '@/data/paths';
import { getStore } from '@/data/session';
import { setLike, TRIP_LIKE } from '@/logic/homeFeed';
import { ActionError, me } from './me';
import { newId } from './ids';
import { Validator } from './validator';

/** Trip Feed (messages + one pinned announcement) and the shared checklist. */

export function postMessage(trip: Trip, text: string, pin = false, now = Date.now()): Message {
  const err = Validator.message(text);
  if (err) throw new ActionError(err);
  const uid = me().uid;
  if (pin && trip.organizerUid !== uid) throw new ActionError('Only the organizer can pin announcements.');
  const m: Message = { id: newId(), tripId: trip.id, authorUid: uid, text: Validator.sanitize(text), createdAt: now, updatedAt: now };
  const store = getStore();
  store.batch(() => {
    store.set(paths.doc(trip.id, 'messages', m.id), m);
    if (pin) store.update<Trip>(paths.trip(trip.id), { pinnedMessageId: m.id });
  });
  return m;
}

export function deleteMessage(trip: Trip, m: Message): void {
  const uid = me().uid;
  if (m.authorUid !== uid && trip.organizerUid !== uid) throw new ActionError('You can only delete your own messages.');
  const store = getStore();
  store.batch(() => {
    store.remove(paths.doc(trip.id, 'messages', m.id));
    if (trip.pinnedMessageId === m.id) store.update<Trip>(paths.trip(trip.id), { pinnedMessageId: null });
  });
}

export function pinMessage(trip: Trip, messageId: string | null): void {
  if (trip.organizerUid !== me().uid) throw new ActionError('Only the organizer can pin announcements.');
  getStore().update<Trip>(paths.trip(trip.id), { pinnedMessageId: messageId });
}

/** Turns my heart on a trip (or one of its stories) on or off. The crew sees it. */
export function toggleLike(tripId: string, key: string = TRIP_LIKE, now = Date.now()): boolean {
  const store = getStore();
  const path = paths.doc(tripId, 'members', me().uid);
  const mine = store.get<Member>(path);
  if (!mine) throw new ActionError('You’re no longer on this trip.');
  const on = mine.likes?.[key] === undefined;
  store.update<Member>(path, { likes: setLike(mine.likes, key, on, now) }, now);
  return on;
}

export function addChecklistItem(trip: Trip, text: string, category: ChecklistItem['category'], assigneeUid: string | null, now = Date.now()): ChecklistItem {
  const clean = Validator.sanitize(text);
  const err = Validator.shortText(clean, 'Item');
  if (err) throw new ActionError(err);
  if (assigneeUid && !trip.memberUids.includes(assigneeUid)) throw new ActionError('That traveler is no longer on this trip.');
  const item: ChecklistItem = { id: newId(), tripId: trip.id, text: clean, category, assigneeUid, done: false, createdAt: now, updatedAt: now };
  getStore().set(paths.doc(trip.id, 'checklist', item.id), item);
  return item;
}

export function toggleChecklist(tripId: string, item: ChecklistItem): void {
  getStore().update<ChecklistItem>(paths.doc(tripId, 'checklist', item.id), { done: !item.done });
}

export function assignChecklist(tripId: string, item: ChecklistItem, assigneeUid: string | null): void {
  getStore().update<ChecklistItem>(paths.doc(tripId, 'checklist', item.id), { assigneeUid });
}

export function deleteChecklistItem(tripId: string, item: ChecklistItem): void {
  getStore().remove(paths.doc(tripId, 'checklist', item.id));
}
