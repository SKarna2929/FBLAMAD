import { isSaved, MAX_SAVED_PER_TRIP, parseSaved, savedForTrip, SavedItem, SavedStay, toggleSaved } from '@/logic/saved';
import type { FlightOption, StayListing } from '@/models/booking';

const listing = (id: string): StayListing => ({
  id,
  kind: 'hotel',
  name: `Hotel ${id}`,
  area: 'Centro',
  lat: 41.9,
  lng: 12.5,
  nightlyCents: 15000,
  rating: 4.5,
  reviews: 100,
  sleeps: 2,
  coverKey: 'rome',
  perks: [],
  source: 'Sample listing',
});

const stay = (id: string, tripId = 't1', savedAt = 1): SavedStay => ({
  kind: 'stay',
  tripId,
  listing: listing(id),
  query: { destination: 'Rome', lat: 41.9, lng: 12.5, checkIn: '2026-12-01', checkOut: '2026-12-04', guests: 2 },
  nights: 3,
  savedAt,
});

const flight = (id: string, tripId = 't1', savedAt = 1): SavedItem => ({
  kind: 'flight',
  tripId,
  flight: { id } as FlightOption,
  passengers: 2,
  savedAt,
});

describe('saved stays and flights', () => {
  it('saves, then unsaves the same listing', () => {
    const once = toggleSaved([], stay('a'));
    expect(isSaved(once, 't1', 'stay', 'a')).toBe(true);
    expect(isSaved(toggleSaved(once, stay('a')), 't1', 'stay', 'a')).toBe(false);
  });

  it('keeps the same listing separately for different trips', () => {
    const list = toggleSaved(toggleSaved([], stay('a', 't1')), stay('a', 't2'));
    expect(list).toHaveLength(2);
    expect(isSaved(list, 't2', 'stay', 'a')).toBe(true);
  });

  it('does not confuse a stay and a flight with the same id', () => {
    const list = toggleSaved([], stay('x'));
    expect(isSaved(list, 't1', 'flight', 'x')).toBe(false);
  });

  it('splits a trip’s items by kind, newest first', () => {
    const list = [stay('a', 't1', 1), flight('f', 't1', 5), stay('b', 't1', 3), stay('c', 't2', 9)];
    const { stays, flights } = savedForTrip(list, 't1');
    expect(stays.map((s) => s.listing.id)).toEqual(['b', 'a']);
    expect(flights).toHaveLength(1);
  });

  it('caps each trip and drops the oldest first', () => {
    let list: SavedItem[] = [stay('other', 't2')];
    for (let i = 0; i < MAX_SAVED_PER_TRIP + 3; i++) list = toggleSaved(list, stay(`s${i}`, 't1', i));
    const mine = list.filter((i) => i.tripId === 't1');
    expect(mine).toHaveLength(MAX_SAVED_PER_TRIP);
    expect(isSaved(list, 't1', 'stay', 's0')).toBe(false);
    expect(isSaved(list, 't1', 'stay', `s${MAX_SAVED_PER_TRIP + 2}`)).toBe(true);
    expect(isSaved(list, 't2', 'stay', 'other')).toBe(true);
  });

  it('ignores malformed storage instead of crashing', () => {
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved('nope')).toEqual([]);
    const good = stay('a');
    expect(parseSaved([good, { kind: 'stay', tripId: 't1' }, { kind: 'boat' }, 42])).toEqual([good]);
  });
});
