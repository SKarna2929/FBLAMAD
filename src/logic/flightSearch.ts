import type { Airport, DepartWindow, FlightEndpoint, FlightFilters, FlightForm, FlightOption } from '@/models/booking';
import { addDays, diffDays, formatDay, minToTime, timeToMin } from './dates';
import { haversineKm } from './geo';

/**
 * Pure rules for flight search: local times across time zones, finding the airport for a place,
 * filtering and sorting results, and checking the search form.
 */

/** Below this, flying makes no sense — the form says so instead of searching. */
export const MIN_FLY_KM = 150;
/** A place within this distance of an airport in the table uses that airport. */
export const AIRPORT_RADIUS_KM = 250;
/** The return must leave at least this long after the outbound lands. */
export const MIN_TURNAROUND_MIN = 120;
export const MAX_PASSENGERS = 9;

/* ───────────────────────────── Time zones ───────────────────────────── */

const EPOCH = '2000-01-01';

/** Minutes since a fixed UTC epoch for a local day + time at an offset of `tz` hours. */
export function toUtcMin(day: string, time: string, tz: number): number {
  return diffDays(EPOCH, day) * 1440 + timeToMin(time) - Math.round(tz * 60);
}

/** The local day and time, at an offset of `tz` hours, for a UTC minute count. */
export function fromUtcMin(utcMin: number, tz: number): { day: string; time: string } {
  const local = utcMin + Math.round(tz * 60);
  const dayIndex = Math.floor(local / 1440);
  return { day: addDays(EPOCH, dayIndex), time: minToTime(local - dayIndex * 1440) };
}

export function departUtc(f: Pick<FlightOption, 'departDay' | 'departTime' | 'from'>): number {
  return toUtcMin(f.departDay, f.departTime, f.from.tz);
}

export function arriveUtc(f: Pick<FlightOption, 'arriveDay' | 'arriveTime' | 'to'>): number {
  return toUtcMin(f.arriveDay, f.arriveTime, f.to.tz);
}

/** True when the return would leave before the outbound has landed (plus time to turn around). */
export function returnTooEarly(outbound: FlightOption, back: FlightOption): boolean {
  return departUtc(back) < arriveUtc(outbound) + MIN_TURNAROUND_MIN;
}

/* ───────────────────────────── Places ───────────────────────────── */

/**
 * The flight endpoint for a place: it keeps the place's own name and position, and borrows the
 * nearest airport's code and time zone when one is close enough. Otherwise it has no code and a
 * time zone estimated from longitude (15° per hour).
 */
export function endpointFor(place: { name: string; lat: number; lng: number }, airports: Airport[]): FlightEndpoint {
  let best: Airport | null = null;
  let bestKm = Infinity;
  for (const a of airports) {
    const km = haversineKm(place, a);
    if (km < bestKm) {
      best = a;
      bestKm = km;
    }
  }
  const near = best && bestKm <= AIRPORT_RADIUS_KM ? best : null;
  return { code: near?.code ?? null, city: place.name, lat: place.lat, lng: place.lng, tz: near ? near.tz : Math.round(place.lng / 15) };
}

export function sameEndpoint(a: FlightEndpoint | null, b: FlightEndpoint | null): boolean {
  if (!a || !b) return a === b;
  return a.city === b.city && a.code === b.code && a.lat === b.lat && a.lng === b.lng;
}

/** "FCO · Rome", or just "Patagonia" when there is no airport code. */
export function endpointLabel(e: Pick<FlightEndpoint, 'code' | 'city'>): string {
  return e.code ? `${e.code} · ${e.city}` : e.city;
}

/** "FCO", or the city name when there is no code. */
export function endpointShort(e: Pick<FlightEndpoint, 'code' | 'city'>): string {
  return e.code ?? e.city;
}

export function tooCloseToFly(a: { lat: number; lng: number }, b: { lat: number; lng: number }): boolean {
  return haversineKm(a, b) < MIN_FLY_KM;
}

/* ───────────────────────────── Labels ───────────────────────────── */

/** "Nonstop", "1 stop · IST", "2 stops · IST, DOH". */
export function stopsLabel(f: Pick<FlightOption, 'stops' | 'layovers'>): string {
  if (f.stops === 0) return 'Nonstop';
  const via = f.layovers.map((l) => endpointShort(l.at)).join(', ');
  return `${f.stops} ${f.stops === 1 ? 'stop' : 'stops'}${via ? ` · ${via}` : ''}`;
}

/** Days between take-off and landing in local dates ("+1" on the arrival time). Can be −1 going west. */
export function dayShift(departDay: string, arriveDay: string): number {
  return diffDays(departDay, arriveDay);
}

export function lowestFareCents(f: Pick<FlightOption, 'fares'>): number {
  return f.fares.reduce((min, fare) => Math.min(min, fare.priceCents), Infinity);
}

/* ───────────────────────────── Filters & sort ───────────────────────────── */

export const DEFAULT_FLIGHT_FILTERS: FlightFilters = { stops: 'any', window: 'any', maxPriceCents: null, sort: 'best' };

export const WINDOWS: Record<Exclude<DepartWindow, 'any'>, { label: string; from: number; to: number }> = {
  night: { label: 'Night · before 6 AM', from: 0, to: 6 * 60 },
  morning: { label: 'Morning · 6 AM – noon', from: 6 * 60, to: 12 * 60 },
  afternoon: { label: 'Afternoon · noon – 6 PM', from: 12 * 60, to: 18 * 60 },
  evening: { label: 'Evening · after 6 PM', from: 18 * 60, to: 24 * 60 },
};

export function inWindow(time: string, window: DepartWindow): boolean {
  if (window === 'any') return true;
  const m = timeToMin(time);
  return m >= WINDOWS[window].from && m < WINDOWS[window].to;
}

/**
 * The "best" order weighs price and time together: each is compared with the cheapest and
 * fastest option on offer, and every change of plane adds a little on top.
 */
function bestScores(flights: FlightOption[]): Map<string, number> {
  const minPrice = Math.min(...flights.map(lowestFareCents));
  const minTime = Math.min(...flights.map((f) => f.durationMin));
  return new Map(flights.map((f) => [f.id, lowestFareCents(f) / minPrice + f.durationMin / minTime + f.stops * 0.25]));
}

/** Flights that pass the filters, in the chosen order. Never mutates its input. */
export function applyFlightFilters(flights: FlightOption[], filters: FlightFilters): FlightOption[] {
  const kept = flights.filter(
    (f) =>
      (filters.stops === 'any' || (filters.stops === 'nonstop' ? f.stops === 0 : f.stops <= 1)) &&
      inWindow(f.departTime, filters.window) &&
      (filters.maxPriceCents == null || lowestFareCents(f) <= filters.maxPriceCents),
  );
  const byDeparture = (a: FlightOption, b: FlightOption) => a.departTime.localeCompare(b.departTime) || a.id.localeCompare(b.id);
  if (filters.sort === 'price') return kept.sort((a, b) => lowestFareCents(a) - lowestFareCents(b) || byDeparture(a, b));
  if (filters.sort === 'duration') return kept.sort((a, b) => a.durationMin - b.durationMin || byDeparture(a, b));
  if (filters.sort === 'departure') return kept.sort(byDeparture);
  if (kept.length === 0) return kept;
  const score = bestScores(kept);
  return kept.sort((a, b) => score.get(a.id)! - score.get(b.id)! || byDeparture(a, b));
}

export function activeFlightFilterCount(filters: FlightFilters): number {
  return (filters.stops !== 'any' ? 1 : 0) + (filters.window !== 'any' ? 1 : 0) + (filters.maxPriceCents != null ? 1 : 0);
}

export type FlightBadge = 'Cheapest' | 'Fastest';

/** Which flight is cheapest and which is fastest (the earliest wins a tie). */
export function flightBadges(flights: FlightOption[]): Record<string, FlightBadge[]> {
  const out: Record<string, FlightBadge[]> = {};
  if (flights.length < 2) return out;
  const pick = (better: (a: FlightOption, b: FlightOption) => number) => [...flights].sort((a, b) => better(a, b) || a.departTime.localeCompare(b.departTime))[0];
  const cheapest = pick((a, b) => lowestFareCents(a) - lowestFareCents(b));
  const fastest = pick((a, b) => a.durationMin - b.durationMin);
  (out[cheapest.id] ??= []).push('Cheapest');
  (out[fastest.id] ??= []).push('Fastest');
  return out;
}

/**
 * Price limits worth offering for these results: roughly the cheaper third and the cheaper
 * two-thirds, rounded up to whole $50. Fixed limits would be useless on a $90 hop and a $900
 * long-haul alike.
 */
export function priceCaps(flights: FlightOption[]): number[] {
  if (flights.length < 3) return [];
  const prices = flights.map(lowestFareCents).sort((a, b) => a - b);
  const max = prices[prices.length - 1];
  const at = (q: number) => Math.ceil(prices[Math.min(prices.length - 1, Math.floor(q * prices.length))] / 5000) * 5000;
  return [...new Set([at(0.34), at(0.67)])].filter((c) => c < max);
}

/* ───────────────────────────── The search form ───────────────────────────── */

/**
 * Flights may leave the day before the trip starts and come home the day after it ends — but
 * never on a day that has already passed.
 */
export function flightWindow(trip: { startDate: string; endDate: string }, today?: string): { first: string; last: string } {
  const first = addDays(trip.startDate, -1);
  return { first: today && today > first ? today : first, last: addDays(trip.endDate, 1) };
}

export interface FlightFormErrors {
  from?: string;
  to?: string;
  depart?: string;
  return?: string;
  passengers?: string;
}

export function validateFlightForm(form: FlightForm, trip: { startDate: string; endDate: string }, today?: string): FlightFormErrors {
  const errors: FlightFormErrors = {};
  const { first, last } = flightWindow(trip, today);
  const span = `${formatDay(first)} and ${formatDay(last)}`;
  if (!form.from) errors.from = 'Pick where you’re flying from.';
  if (!form.to) errors.to = 'Pick where you’re flying to.';
  else if (form.from && tooCloseToFly(form.from, form.to)) errors.to = 'These places are too close to fly between.';
  if (first > last) errors.depart = 'This trip is over, so there are no flights left to find.';
  else if (form.departDay < first || form.departDay > last) errors.depart = first === last ? `The only day left to fly is ${formatDay(first)}.` : `Pick a departure day between ${span}.`;
  if (form.tripType === 'round') {
    if (form.returnDay < form.departDay) errors.return = 'The return can’t be before the departure.';
    else if (form.returnDay > last) errors.return = `Pick a return day between ${formatDay(form.departDay)} and ${formatDay(last)}.`;
  }
  if (!Number.isInteger(form.passengers) || form.passengers < 1 || form.passengers > MAX_PASSENGERS) errors.passengers = `Between 1 and ${MAX_PASSENGERS} travelers can search together.`;
  return errors;
}

/** The first problem, in the order the fields appear on screen. */
export function firstFormError(errors: FlightFormErrors): string | null {
  return errors.from ?? errors.to ?? errors.depart ?? errors.return ?? errors.passengers ?? null;
}
