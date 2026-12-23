import { getSupabase } from '@/config/supabase';
import { paths } from '@/data/paths';
import { getStore, useDataStore } from '@/data/session';
import type { BlockedPerson, Doc, ReportReason } from '@/models';
import { authService } from './authService';
import { ActionError, me } from './me';
import { Validator } from './validator';

/** Reporting content and blocking people. Blocks are ordinary synced documents, so they work offline. */

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'harassment', label: 'Bullying or harassment' },
  { id: 'hate', label: 'Hate speech' },
  { id: 'sexual', label: 'Nudity or sexual content' },
  { id: 'violence', label: 'Violence or threats' },
  { id: 'spam', label: 'Spam or a scam' },
  { id: 'other', label: 'Something else' },
];

export interface ReportTarget {
  tripId: string;
  coll: 'messages' | 'posts';
  id: string;
  authorUid: string;
}

/** Sends a report. The server makes its own copy of the content, so it can't be faked or lost. */
export async function reportContent(t: ReportTarget, reason: ReportReason, details = ''): Promise<void> {
  const uid = me().uid;
  if (t.authorUid === uid) throw new ActionError('You can’t report yourself.');
  const note = Validator.sanitize(details).slice(0, 500);
  if (authService.mode === 'demo') {
    const id = `${uid}_${t.id}`;
    getStore().set<Doc & Record<string, unknown>>(paths.local(`reports/${id}`), { ...t, id, contentId: t.id, reason, details: note, updatedAt: Date.now() });
    return;
  }
  if (!useDataStore.getState().online) throw new ActionError('Reporting needs an internet connection. Try again when you’re online.');
  const { error } = await getSupabase().rpc('report_content', { p_trip: t.tripId, p_coll: t.coll, p_id: t.id, p_reason: reason, p_details: note });
  if (error) throw new ActionError('Your report didn’t send. Check your connection and try again.');
}

export function blockPerson(uid: string, displayName: string, now = Date.now()): void {
  const mine = me().uid;
  if (uid === mine) throw new ActionError('You can’t block yourself.');
  getStore().set<BlockedPerson>(paths.block(mine, uid), { id: uid, displayName: displayName.slice(0, 60), updatedAt: now });
}

export function isBlocked(uid: string): boolean {
  return getStore().get<BlockedPerson>(paths.block(me().uid, uid)) !== undefined;
}

export function unblockPerson(uid: string): void {
  getStore().remove(paths.block(me().uid, uid));
}
