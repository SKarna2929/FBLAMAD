import type { MapRegion, StayFilters, StayListing } from '@/models/booking';
import { diffDays } from './dates';

/** Pure rules for the stay search: filtering, sorting, pricing and fitting the map. */

export const DEFAULT_STAY_FILTERS: StayFilters = { kind: 'all', maxNightlyCents: null, minRating: null, sort: 'recommended' };

/** Nights between check-in and check-out (never less than one). */
export function stayNights(checkIn: string, checkOut: string): number {
  return Math.max(1, diffDays(checkIn, checkOut));
}

export function stayTotalCents(listing: Pick<StayListing, 'nightlyCents'>, nights: number): number {
  return listing.nightlyCents * Math.max(1, nights);
}

/** Higher is better: rating counts most, a long review history adds trust, price pulls it down. */
function recommendScore(l: StayListing): number {
  return l.rating * 20 + Math.min(20, Math.log10(Math.max(1, l.reviews)) * 8) - l.nightlyCents / 2500;
}

/** Listings that pass the filters, in the chosen order. Never mutates its input. */
export function applyStayFilters(listings: StayListing[], filters: StayFilters): StayListing[] {
  const kept = listings.filter(
    (l) =>
      (filters.kind === 'all' || l.kind === filters.kind) &&
      (filters.maxNightlyCents == null || l.nightlyCents <= filters.maxNightlyCents) &&
      (filters.minRating == null || l.rating >= filters.minRating),
  );
  const byName = (a: StayListing, b: StayListing) => a.name.localeCompare(b.name);
  if (filters.sort === 'price') return kept.sort((a, b) => a.nightlyCents - b.nightlyCents || byName(a, b));
  if (filters.sort === 'rating') return kept.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews || byName(a, b));
  return kept.sort((a, b) => recommendScore(b) - recommendScore(a) || byName(a, b));
}

/** How many filters are narrowing the list (the sort order is not a filter). */
export function activeFilterCount(filters: StayFilters): number {
  return (filters.kind !== 'all' ? 1 : 0) + (filters.maxNightlyCents != null ? 1 : 0) + (filters.minRating != null ? 1 : 0);
}

/**
 * The map region that shows every point with a little room around the edge. With no points it
 * centres on the fallback at a city-sized zoom.
 */
export function regionFor(points: { lat: number; lng: number }[], fallback: { lat: number; lng: number }): MapRegion {
  if (points.length === 0) return { latitude: fallback.lat, longitude: fallback.lng, latitudeDelta: 0.06, longitudeDelta: 0.06 };
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  const PAD = 1.5;
  const MIN = 0.012;
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(MIN, (maxLat - minLat) * PAD),
    longitudeDelta: Math.max(MIN, (maxLng - minLng) * PAD),
  };
}
