/**
 * Document paths — the same on the device and in sync (supabaseRows.ts maps each path to a
 * database row), so app code never has to translate. Everything a trip owns lives under trips/{tripId}/…
 */
export const TRIP_COLLECTIONS = [
  'members',
  'cards',
  'swipes',
  'vetoes',
  'items',
  'decisions',
  'expenses',
  'payments',
  'messages',
  'checklist',
  'posts',
  'needs',
  'meta',
] as const;

export type TripCollection = (typeof TRIP_COLLECTIONS)[number];

export const paths = {
  trips: 'trips',
  trip: (tripId: string) => `trips/${tripId}`,
  coll: (tripId: string, c: TripCollection) => `trips/${tripId}/${c}`,
  doc: (tripId: string, c: TripCollection, id: string) => `trips/${tripId}/${c}/${id}`,
  comfort: (tripId: string) => `trips/${tripId}/meta/comfort`,
  invites: 'invites',
  invite: (code: string) => `invites/${code}`,
  /** People I've blocked. Under my uid because demo travelers share one database. */
  blocks: (uid: string) => `blocks/${uid}/people`,
  block: (uid: string, blockedUid: string) => `blocks/${uid}/people/${blockedUid}`,
  /** Device-only documents (never synced). */
  local: (name: string) => `local/${name}`,
};

export function parentOf(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

export function idOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function isUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}
