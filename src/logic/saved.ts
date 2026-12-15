import type { FlightOption, StayListing, StayQuery } from '@/models/booking';

/**
 * Saved stays and flights: a short list the traveler keeps while comparing, per trip. Pure
 * functions over a plain array, so the rules are unit-tested; the store only persists the result.
 *
 * Each item keeps a copy of what was saved (the listing or the flight), so the Saved tab can show
 * it without searching again and the price shown is the price that was saved.
 */
export interface SavedStay {
  kind: 'stay';
  tripId: string;
  listing: StayListing;
  query: StayQuery;
  nights: number;
  savedAt: number;
}

export interface SavedFlight {
  kind: 'flight';
  tripId: string;
  flight: FlightOption;
  passengers: number;
  savedAt: number;
}

export type SavedItem = SavedStay | SavedFlight;

/** Most saved items a trip keeps; the oldest drop off first. */
export const MAX_SAVED_PER_TRIP = 30;

function refId(item: SavedItem): string {
  return item.kind === 'stay' ? item.listing.id : item.flight.id;
}

/** Identity of a saved item: the same listing or flight saved twice for one trip is one item. */
export function savedKey(item: Pick<SavedItem, 'kind' | 'tripId'> & { refId: string }): string {
  return `${item.tripId}|${item.kind}|${item.refId}`;
}

export function keyOf(item: SavedItem): string {
  return savedKey({ kind: item.kind, tripId: item.tripId, refId: refId(item) });
}

export function isSaved(list: SavedItem[], tripId: string, kind: SavedItem['kind'], id: string): boolean {
  const key = savedKey({ kind, tripId, refId: id });
  return list.some((i) => keyOf(i) === key);
}

/** Adds the item, or removes it if it is already saved. Newest first; capped per trip. */
export function toggleSaved(list: SavedItem[], item: SavedItem): SavedItem[] {
  const key = keyOf(item);
  if (list.some((i) => keyOf(i) === key)) return list.filter((i) => keyOf(i) !== key);
  const next = [item, ...list];
  const forTrip = next.filter((i) => i.tripId === item.tripId);
  if (forTrip.length <= MAX_SAVED_PER_TRIP) return next;
  const drop = new Set(forTrip.slice(MAX_SAVED_PER_TRIP).map(keyOf));
  return next.filter((i) => !drop.has(keyOf(i)));
}

/** One trip's saved items, newest first, split by kind. */
export function savedForTrip(list: SavedItem[], tripId: string): { stays: SavedStay[]; flights: SavedFlight[] } {
  const mine = list.filter((i) => i.tripId === tripId).sort((a, b) => b.savedAt - a.savedAt);
  return {
    stays: mine.filter((i): i is SavedStay => i.kind === 'stay'),
    flights: mine.filter((i): i is SavedFlight => i.kind === 'flight'),
  };
}

/** Keeps only well-formed items from storage (anything else is dropped, never crashes). */
export function parseSaved(raw: unknown): SavedItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((i): i is SavedItem => {
    if (!i || typeof i !== 'object') return false;
    const o = i as Record<string, unknown>;
    if (typeof o.tripId !== 'string' || typeof o.savedAt !== 'number') return false;
    if (o.kind === 'stay') return !!o.listing && typeof (o.listing as { id?: unknown }).id === 'string' && !!o.query && typeof o.nights === 'number';
    if (o.kind === 'flight') return !!o.flight && typeof (o.flight as { id?: unknown }).id === 'string' && typeof o.passengers === 'number';
    return false;
  });
}
