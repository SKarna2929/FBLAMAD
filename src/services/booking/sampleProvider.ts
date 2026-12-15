import type { CoverKey } from '@/models';
import type { StayKind, StayListing, StayQuery } from '@/models/booking';
import type { BookingProvider } from './provider';
import { sampleFlights } from './sampleFlights';

/**
 * Sample listings for the demo: invented places scattered around the destination, so the search,
 * filters and map can be shown with no network, no API key and no account. The same search
 * always returns the same listings. Nothing here is a real property and nothing can be booked.
 */

const HOTEL_NAMES = ['Lantern Hotel', 'Riverside Inn', 'Old Town Hotel', 'Garden Court Hotel', 'Station House Hotel', 'Harbour View Hotel', 'Market Square Inn', 'The Courtyard'];
const RENTAL_NAMES = ['Sunny Loft', 'Corner Townhouse', 'Rooftop Apartment', 'Quiet Garden Flat', 'Canal-side Studio', 'Family Terrace House', 'Skylight Apartment', 'The Blue Door'];
const AREAS = ['Old Town', 'Riverside', 'Market Quarter', 'Station District', 'Garden District', 'Harbour', 'University Quarter', 'Hillside'];
const HOTEL_PERKS = ['Breakfast included', 'Free cancellation', '24-hour desk', 'Step-free access', 'Luggage storage'];
const RENTAL_PERKS = ['Whole place', 'Kitchen', 'Washer', 'Self check-in', 'Free cancellation'];
const COVERS: CoverKey[] = ['kyoto', 'amalfi', 'cappadocia', 'rome', 'maldives'];

/** Small deterministic generator (mulberry32), seeded from the search. */
function seeded(seed: string): () => number {
  let h = 1779033703;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleStays(query: StayQuery, count = 14): StayListing[] {
  const rand = seeded(`${query.destination}|${query.lat.toFixed(2)}|${query.lng.toFixed(2)}`);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  // Roughly 2.5 km in each direction; longitude degrees shrink away from the equator.
  const latSpread = 0.022;
  const lngSpread = latSpread / Math.max(0.2, Math.cos((query.lat * Math.PI) / 180));
  const used = new Set<string>();

  return Array.from({ length: count }, (_unused, i): StayListing => {
    const kind: StayKind = rand() < 0.5 ? 'hotel' : 'rental';
    let name = pick(kind === 'hotel' ? HOTEL_NAMES : RENTAL_NAMES);
    // Names never repeat within one search.
    for (let tries = 0; used.has(name) && tries < 12; tries++) name = pick(kind === 'hotel' ? HOTEL_NAMES : RENTAL_NAMES);
    if (used.has(name)) name = `${name} ${i + 1}`;
    used.add(name);
    const sleeps = kind === 'hotel' ? 2 + Math.floor(rand() * 3) : 3 + Math.floor(rand() * 6);
    const base = kind === 'hotel' ? 9000 + rand() * 16000 : 7000 + rand() * 9000 + sleeps * 2200;
    const perks = (kind === 'hotel' ? HOTEL_PERKS : RENTAL_PERKS).filter(() => rand() < 0.5).slice(0, 2);
    return {
      id: `sample-${i + 1}`,
      kind,
      name,
      area: pick(AREAS),
      lat: query.lat + (rand() * 2 - 1) * latSpread,
      lng: query.lng + (rand() * 2 - 1) * lngSpread,
      nightlyCents: Math.round(base / 500) * 500,
      rating: Math.round((3.8 + rand() * 1.1) * 10) / 10,
      reviews: 12 + Math.floor(rand() * 900),
      sleeps,
      coverKey: pick(COVERS),
      perks: perks.length ? perks : [kind === 'hotel' ? HOTEL_PERKS[0] : RENTAL_PERKS[0]],
      source: 'Sample listing',
    };
  });
}

export const sampleProvider: BookingProvider = {
  label: 'Sample listings',
  sample: true,
  // Resolves on the next tick, so screens exercise their loading state exactly as they would with a real provider.
  searchStays: (query) => new Promise((resolve) => setTimeout(() => resolve(sampleStays(query)), 350)),
  searchFlights: (query) => new Promise((resolve) => setTimeout(() => resolve(sampleFlights(query)), 450)),
};
