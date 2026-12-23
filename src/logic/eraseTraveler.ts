import type { ChecklistItem, Doc, ItineraryItem, Member, Message, StoryItem, Trip } from '@/models';
import type { DocStore } from '@/data/docStore';
import { idOf, paths } from '@/data/paths';

/**
 * Demo mode's version of the database function delete_account(): the shared on-device database
 * plays the server, so other demo travelers on this phone must see the same result.
 *
 * Removes what the person wrote, hands on trips they organize, deletes trips with nobody left,
 * and keeps expenses and payments (totals and splits) without a name to go with the id.
 */
const safeUid = (uid: string) => uid.replace(/[^A-Za-z0-9_-]/g, '_');

export function eraseTraveler(store: DocStore, uid: string, needTokens: string[], now = Date.now()): void {
  store.batch(() => {
    for (const trip of store.list<Trip>(paths.trips)) {
      const rest = trip.memberUids.filter((u) => u !== uid);
      if (rest.length === 0) {
        store.removeTree(paths.trip(trip.id));
        store.remove(paths.invite(trip.inviteCode));
        continue;
      }
      const wasMember = rest.length < trip.memberUids.length;
      const pinned = trip.pinnedMessageId ? store.get<Message>(paths.doc(trip.id, 'messages', trip.pinnedMessageId)) : undefined;
      const patch: Partial<Trip> = {};
      if (pinned?.authorUid === uid) patch.pinnedMessageId = null;
      if (wasMember) patch.memberUids = rest;
      if (trip.organizerUid === uid) {
        const heir =
          store
            .list<Member>(paths.coll(trip.id, 'members'))
            .filter((m) => rest.includes(m.uid) && m.status !== 'left')
            .sort((a, b) => Number(b.role === 'organizer') - Number(a.role === 'organizer') || a.joinedAt - b.joinedAt)[0]?.uid ?? rest[0];
        patch.organizerUid = heir;
        store.update<Member>(paths.doc(trip.id, 'members', heir), { role: 'organizer' }, now);
      }
      if (Object.keys(patch).length > 0) store.update<Trip>(paths.trip(trip.id), patch, now);

      for (const coll of ['messages', 'posts'] as const) {
        for (const d of store.list<Message | StoryItem>(paths.coll(trip.id, coll))) {
          if (d.authorUid === uid) store.remove(paths.doc(trip.id, coll, d.id));
        }
      }
      for (const coll of ['swipes', 'vetoes'] as const) {
        for (const d of store.list<Doc>(paths.coll(trip.id, coll))) {
          if (d.id.startsWith(`${uid}_`)) store.remove(paths.doc(trip.id, coll, d.id));
        }
      }
      for (const id of [uid, ...needTokens]) store.remove(paths.doc(trip.id, 'needs', id));
      store.remove(paths.doc(trip.id, 'members', uid));
      for (const i of store.list<ItineraryItem>(paths.coll(trip.id, 'items'))) {
        if (!(uid in (i.rsvp ?? {}))) continue;
        const rsvp = { ...i.rsvp };
        delete rsvp[uid];
        store.update<ItineraryItem>(paths.doc(trip.id, 'items', i.id), { rsvp }, now);
      }
      for (const c of store.list<ChecklistItem>(paths.coll(trip.id, 'checklist'))) {
        if (c.assigneeUid === uid) store.update<ChecklistItem>(paths.doc(trip.id, 'checklist', c.id), { assigneeUid: null }, now);
      }
    }
    // My block list, anyone's block of me, and device-only documents that are mine.
    for (const p of store.paths('blocks')) if (p.startsWith(`${paths.blocks(uid)}/`) || idOf(p) === uid) store.remove(p);
    for (const p of store.paths('local')) {
      const id = idOf(p);
      if ((p.startsWith('local/copilot/') && id.startsWith(`${safeUid(uid)}_`)) || (p.startsWith('local/reports/') && id.startsWith(`${uid}_`))) store.remove(p);
    }
  });
}

/** Post ids whose full-size photo this person added on this phone. */
export function photosBy(store: DocStore, uid: string): string[] {
  return store
    .list<Trip>(paths.trips)
    .flatMap((t) => store.list<StoryItem>(paths.coll(t.id, 'posts')))
    .filter((p) => p.authorUid === uid)
    .map((p) => p.id);
}
