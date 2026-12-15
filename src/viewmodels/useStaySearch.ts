import { useEffect, useMemo, useState } from 'react';

import { POPULAR_PLACES } from '@/data/places';
import { addDays, todayIso } from '@/logic/dates';
import { hasCoords } from '@/logic/geo';
import { applyStayFilters, DEFAULT_STAY_FILTERS, regionFor, stayNights } from '@/logic/staySearch';
import type { ItineraryItem, Trip } from '@/models';
import type { MapRegion, StayFilters, StayListing, StayQuery } from '@/models/booking';
import { bookingProvider } from '@/services/booking';
import type { TripData } from './useTripData';

/**
 * Where on the map a trip is: the place picked when the trip was created, else a well-known
 * place matching its destination, else anywhere already pinned on its itinerary.
 */
export function tripCenter(trip: Trip, items: ItineraryItem[]): { lat: number; lng: number } | null {
  if (trip.place && Number.isFinite(trip.place.lat) && Number.isFinite(trip.place.lng)) return { lat: trip.place.lat, lng: trip.place.lng };
  const city = trip.destination.split(',')[0].trim().toLowerCase();
  const known = POPULAR_PLACES.find((p) => p[0].toLowerCase() === city);
  if (known) return { lat: known[3], lng: known[4] };
  const pinned = items.map((i) => i.location).find((p) => hasCoords(p));
  return pinned && hasCoords(pinned) ? { lat: pinned.lat, lng: pinned.lng } : null;
}

export interface StaySearch {
  /** null when the trip has no place on the map to search around. */
  query: StayQuery | null;
  nights: number;
  status: 'loading' | 'ready' | 'error';
  /** Listings that pass the filters, in order. */
  visible: StayListing[];
  /** How many came back before filtering. */
  total: number;
  filters: StayFilters;
  setFilters: (next: StayFilters) => void;
  selected: StayListing | null;
  select: (id: string | null) => void;
  region: MapRegion | null;
  retry: () => void;
  providerLabel: string;
  sample: boolean;
}

/**
 * ViewModel for the stay search: builds the query from the trip, runs it through the booking
 * provider, applies the filters, and holds the one piece of state the list and the map share —
 * which listing is selected.
 */
export function useStaySearch(data: TripData | null): StaySearch {
  const trip = data?.trip ?? null;
  const center = useMemo(() => (trip && data ? tripCenter(trip, data.items) : null), [trip, data]);
  const guests = data?.members.length ?? 1;
  const destination = trip?.destination ?? '';
  // A trip already under way searches from tonight, not from a check-in day that has passed.
  const today = todayIso();
  const checkIn = trip ? (today > trip.startDate && today < trip.endDate ? today : trip.startDate) : '';
  // A one-day trip still needs a night to stay.
  const checkOut = trip ? (trip.endDate > checkIn ? trip.endDate : addDays(checkIn, 1)) : '';
  const lat = center?.lat;
  const lng = center?.lng;

  const query = useMemo<StayQuery | null>(
    () => (lat == null || lng == null || !checkIn ? null : { destination, lat, lng, checkIn, checkOut, guests }),
    [destination, lat, lng, checkIn, checkOut, guests],
  );

  const [filters, setFilters] = useState<StayFilters>(DEFAULT_STAY_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Each result remembers which search it answers. While a newer search is running, the old
  // result no longer matches, so the screen shows "loading" without the effect resetting state.
  const searchKey = query ? `${query.destination}|${query.lat}|${query.lng}|${query.checkIn}|${query.checkOut}|${query.guests}|${attempt}` : '';
  const [result, setResult] = useState<{ key: string; status: 'ready' | 'error'; listings: StayListing[] } | null>(null);

  useEffect(() => {
    if (!query) return undefined;
    let alive = true;
    bookingProvider
      .searchStays(query)
      .then((listings) => {
        if (alive) setResult({ key: searchKey, status: 'ready', listings });
      })
      .catch(() => {
        if (alive) setResult({ key: searchKey, status: 'error', listings: [] });
      });
    return () => {
      alive = false;
    };
  }, [query, searchKey]);

  const current = result && result.key === searchKey ? result : null;
  const status: StaySearch['status'] = current ? current.status : 'loading';
  const listings = useMemo(() => current?.listings ?? [], [current]);
  const visible = useMemo(() => applyStayFilters(listings, filters), [listings, filters]);
  // A listing the filters have hidden cannot stay selected.
  const selected = useMemo(() => visible.find((l) => l.id === selectedId) ?? null, [visible, selectedId]);
  const region = useMemo(() => (lat == null || lng == null ? null : regionFor(visible, { lat, lng })), [visible, lat, lng]);

  return {
    query,
    nights: query ? stayNights(query.checkIn, query.checkOut) : 1,
    status,
    visible,
    total: listings.length,
    filters,
    setFilters,
    selected,
    select: setSelectedId,
    region,
    retry: () => setAttempt((n) => n + 1),
    providerLabel: bookingProvider.label,
    sample: bookingProvider.sample,
  };
}
