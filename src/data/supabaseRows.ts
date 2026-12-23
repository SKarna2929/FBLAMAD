import type { Doc } from '@/models';
import { TRIP_COLLECTIONS, type TripCollection } from './paths';

/**
 * Document path ⇄ Supabase row. The app keeps its path-based document store; only the sync layer
 * knows that `trips/{id}` is a row in `trips` and `trips/{id}/{coll}/{doc}` a row in `trip_docs`.
 * Trips lift `memberUids` and `organizerUid` into columns because row level security reads them.
 */
export type RowTable = 'trips' | 'trip_docs' | 'invites' | 'profiles' | 'user_blocks';

export type RowRef =
  | { table: 'trips'; id: string }
  | { table: 'trip_docs'; tripId: string; coll: TripCollection; id: string }
  | { table: 'invites'; code: string }
  | { table: 'profiles'; uid: string }
  | { table: 'user_blocks'; blocker: string; blocked: string };

type Row = Record<string, unknown>;

export function refFor(path: string): RowRef | null {
  const p = path.split('/');
  if (p.some((s) => s === '')) return null;
  if (p[0] === 'trips' && p.length === 2) return { table: 'trips', id: p[1] };
  if (p[0] === 'trips' && p.length === 4 && (TRIP_COLLECTIONS as readonly string[]).includes(p[2])) {
    return { table: 'trip_docs', tripId: p[1], coll: p[2] as TripCollection, id: p[3] };
  }
  if (p[0] === 'invites' && p.length === 2) return { table: 'invites', code: p[1] };
  if (p[0] === 'blocks' && p[2] === 'people' && p.length === 4) return { table: 'user_blocks', blocker: p[1], blocked: p[3] };
  if (p[0] === 'users' && p.length === 2) return { table: 'profiles', uid: p[1] };
  return null;
}

/** JSON clean: drops undefined, guarantees a numeric `updatedAt`. */
function clean(data: Doc): Doc & Record<string, unknown> {
  const out = JSON.parse(JSON.stringify(data)) as Doc & Record<string, unknown>;
  if (typeof out.updatedAt !== 'number') out.updatedAt = 0;
  return out;
}

export function toRow(ref: RowRef, data: Doc): Row {
  const d = clean(data);
  switch (ref.table) {
    case 'trips':
      return { id: ref.id, organizer_uid: d.organizerUid, member_uids: d.memberUids ?? [], updated_at: d.updatedAt, data: d };
    case 'trip_docs':
      return { trip_id: ref.tripId, coll: ref.coll, id: ref.id, updated_at: d.updatedAt, data: d };
    case 'invites':
      return { code: ref.code, trip_id: d.tripId, updated_at: d.updatedAt };
    case 'profiles':
      return { uid: ref.uid, updated_at: d.updatedAt, data: d };
    case 'user_blocks':
      return { blocker_uid: ref.blocker, blocked_uid: ref.blocked, blocked_name: String(d.displayName ?? '').slice(0, 60), updated_at: d.updatedAt };
  }
}

export function fromRow(table: RowTable, row: Row): { path: string; data: Doc } {
  const stamp = typeof row.updated_at === 'number' ? row.updated_at : Number(row.updated_at ?? 0);
  switch (table) {
    case 'trips':
      return { path: `trips/${row.id}`, data: { ...(row.data as Doc), id: String(row.id), updatedAt: stamp } };
    case 'trip_docs':
      return { path: `trips/${row.trip_id}/${row.coll}/${row.id}`, data: { ...(row.data as Doc), id: String(row.id), updatedAt: stamp } };
    case 'invites':
      return { path: `invites/${row.code}`, data: { id: String(row.code), tripId: String(row.trip_id), updatedAt: stamp } as Doc };
    case 'profiles':
      return { path: `users/${row.uid}`, data: { ...(row.data as Doc), id: String(row.uid), updatedAt: stamp } };
    case 'user_blocks':
      return { path: `blocks/${row.blocker_uid}/people/${row.blocked_uid}`, data: { id: String(row.blocked_uid), displayName: String(row.blocked_name ?? ''), updatedAt: stamp } as Doc };
  }
}
