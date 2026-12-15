import { activeFilterCount, applyStayFilters, DEFAULT_STAY_FILTERS, regionFor, stayNights, stayTotalCents } from '@/logic/staySearch';
import type { StayListing, StayQuery } from '@/models/booking';
import { sampleStays } from '@/services/booking/sampleProvider';

function stay(id: string, over: Partial<StayListing> = {}): StayListing {
  return { id, kind: 'hotel', name: `Stay ${id}`, area: 'Old Town', lat: 35, lng: 135, nightlyCents: 12000, rating: 4.5, reviews: 100, sleeps: 2, coverKey: 'kyoto', perks: [], source: 'Test', ...over };
}

const KYOTO: StayQuery = { destination: 'Kyoto, Japan', lat: 35.0116, lng: 135.7681, checkIn: '2026-11-15', checkOut: '2026-11-20', guests: 6 };

describe('stay pricing', () => {
  test('nights run from check-in to check-out, and never drop below one', () => {
    expect(stayNights('2026-11-15', '2026-11-20')).toBe(5);
    expect(stayNights('2026-11-15', '2026-11-15')).toBe(1);
  });

  test('the total is the nightly rate times the nights, in cents', () => {
    expect(stayTotalCents({ nightlyCents: 12050 }, 5)).toBe(60250);
  });
});

describe('stay filters', () => {
  const all = [
    stay('a', { kind: 'hotel', nightlyCents: 20000, rating: 4.9, reviews: 500 }),
    stay('b', { kind: 'rental', nightlyCents: 9000, rating: 4.1, reviews: 40 }),
    stay('c', { kind: 'rental', nightlyCents: 15000, rating: 4.6, reviews: 220 }),
    stay('d', { kind: 'hotel', nightlyCents: 30000, rating: 3.9, reviews: 12 }),
  ];
  const ids = (list: StayListing[]) => list.map((l) => l.id);

  test('with no filters every listing is kept', () => {
    expect(ids(applyStayFilters(all, DEFAULT_STAY_FILTERS)).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  test('kind, price cap and minimum rating each narrow the list, and combine', () => {
    expect(ids(applyStayFilters(all, { ...DEFAULT_STAY_FILTERS, kind: 'rental' })).sort()).toEqual(['b', 'c']);
    expect(ids(applyStayFilters(all, { ...DEFAULT_STAY_FILTERS, maxNightlyCents: 15000 })).sort()).toEqual(['b', 'c']);
    expect(ids(applyStayFilters(all, { ...DEFAULT_STAY_FILTERS, minRating: 4.5 })).sort()).toEqual(['a', 'c']);
    expect(ids(applyStayFilters(all, { kind: 'rental', maxNightlyCents: 15000, minRating: 4.5, sort: 'recommended' }))).toEqual(['c']);
  });

  test('a price cap includes a listing priced exactly at the cap', () => {
    expect(ids(applyStayFilters(all, { ...DEFAULT_STAY_FILTERS, maxNightlyCents: 9000 }))).toEqual(['b']);
  });

  test('sorting by price is cheapest first, by rating is best first', () => {
    expect(ids(applyStayFilters(all, { ...DEFAULT_STAY_FILTERS, sort: 'price' }))).toEqual(['b', 'c', 'a', 'd']);
    expect(ids(applyStayFilters(all, { ...DEFAULT_STAY_FILTERS, sort: 'rating' }))).toEqual(['a', 'c', 'b', 'd']);
  });

  test('the recommended order puts a poorly rated, expensive stay last', () => {
    const order = ids(applyStayFilters(all, DEFAULT_STAY_FILTERS));
    expect(order[order.length - 1]).toBe('d');
  });

  test('filtering does not change the list it was given', () => {
    const before = ids(all);
    applyStayFilters(all, { ...DEFAULT_STAY_FILTERS, sort: 'price' });
    expect(ids(all)).toEqual(before);
  });

  test('the filter count ignores the sort order', () => {
    expect(activeFilterCount(DEFAULT_STAY_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_STAY_FILTERS, sort: 'price' })).toBe(0);
    expect(activeFilterCount({ kind: 'hotel', maxNightlyCents: 10000, minRating: 4, sort: 'rating' })).toBe(3);
  });
});

describe('map region', () => {
  test('every point sits inside the region', () => {
    const points = [
      { lat: 35.0, lng: 135.7 },
      { lat: 35.04, lng: 135.79 },
      { lat: 34.98, lng: 135.75 },
    ];
    const r = regionFor(points, { lat: 0, lng: 0 });
    for (const p of points) {
      expect(Math.abs(p.lat - r.latitude)).toBeLessThan(r.latitudeDelta / 2);
      expect(Math.abs(p.lng - r.longitude)).toBeLessThan(r.longitudeDelta / 2);
    }
  });

  test('with no points it centres on the fallback', () => {
    const r = regionFor([], { lat: 41.9, lng: 12.5 });
    expect(r.latitude).toBe(41.9);
    expect(r.longitude).toBe(12.5);
    expect(r.latitudeDelta).toBeGreaterThan(0);
  });

  test('a single point still gets a usable zoom', () => {
    const r = regionFor([{ lat: 35, lng: 135 }], { lat: 0, lng: 0 });
    expect(r.latitudeDelta).toBeGreaterThan(0.01);
    expect(r.longitudeDelta).toBeGreaterThan(0.01);
  });
});

describe('sample listings', () => {
  const stays = sampleStays(KYOTO);

  test('the same search always returns the same listings', () => {
    expect(sampleStays(KYOTO)).toEqual(stays);
  });

  test('a different destination returns different listings', () => {
    const rome = sampleStays({ ...KYOTO, destination: 'Rome, Italy', lat: 41.9028, lng: 12.4964 });
    expect(rome.map((l) => `${l.name}|${l.nightlyCents}`)).not.toEqual(stays.map((l) => `${l.name}|${l.nightlyCents}`));
  });

  test('ids and names are unique', () => {
    expect(new Set(stays.map((l) => l.id)).size).toBe(stays.length);
    expect(new Set(stays.map((l) => l.name)).size).toBe(stays.length);
  });

  test('every listing is near the destination, sensibly priced and rated, and marked as a sample', () => {
    for (const l of stays) {
      expect(Math.abs(l.lat - KYOTO.lat)).toBeLessThan(0.03);
      expect(Math.abs(l.lng - KYOTO.lng)).toBeLessThan(0.05);
      expect(Number.isInteger(l.nightlyCents)).toBe(true);
      expect(l.nightlyCents).toBeGreaterThanOrEqual(5000);
      expect(l.rating).toBeGreaterThanOrEqual(3.8);
      expect(l.rating).toBeLessThanOrEqual(5);
      expect(l.sleeps).toBeGreaterThanOrEqual(2);
      expect(l.source).toBe('Sample listing');
    }
  });

  test('both hotels and rentals appear', () => {
    expect(stays.some((l) => l.kind === 'hotel')).toBe(true);
    expect(stays.some((l) => l.kind === 'rental')).toBe(true);
  });
});
