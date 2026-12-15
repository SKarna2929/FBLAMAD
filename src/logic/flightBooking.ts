import type { ItineraryItem } from '@/models';
import type { FlightFare, FlightForm, FlightLeg, FlightOption, FlightSelection } from '@/models/booking';
import { endpointLabel, endpointShort, returnTooEarly, sameEndpoint, stopsLabel } from './flightSearch';
import { hasCoords, haversineKm } from './geo';
import { isFlight, isSequenced } from './schedule';

/**
 * The flight-booking flow as a pure reducer: what was searched for, and which flight and fare
 * were chosen for each leg. Screens hold it in a store; every rule about what a change clears
 * lives here, so it is tested without any UI.
 */

export interface FlightDraft {
  tripId: string | null;
  form: FlightForm | null;
  outbound: FlightSelection | null;
  inbound: FlightSelection | null;
}

export const EMPTY_DRAFT: FlightDraft = { tripId: null, form: null, outbound: null, inbound: null };

export type DraftAction =
  /** Open the flow for a trip. Coming back to the same trip picks up where it was left. */
  | { type: 'start'; tripId: string; form: FlightForm }
  | { type: 'edit'; patch: Partial<FlightForm> }
  | { type: 'choose'; leg: FlightLeg; selection: FlightSelection }
  | { type: 'clear'; leg: FlightLeg }
  | { type: 'reset' };

/** Fields that change which outbound flights exist; editing one clears both chosen flights. */
const SEARCH_FIELDS = ['tripType', 'departDay', 'passengers', 'cabin'] as const;

export function draftReducer(state: FlightDraft, action: DraftAction): FlightDraft {
  switch (action.type) {
    case 'start':
      if (state.tripId === action.tripId && state.form) return state;
      return { tripId: action.tripId, form: action.form, outbound: null, inbound: null };

    case 'edit': {
      if (!state.form) return state;
      const form: FlightForm = { ...state.form, ...action.patch };
      // A departure moved past the return drags the return along with it.
      if (form.returnDay < form.departDay) form.returnDay = form.departDay;
      const routeChanged = !sameEndpoint(form.from, state.form.from) || !sameEndpoint(form.to, state.form.to);
      const searchChanged = routeChanged || SEARCH_FIELDS.some((k) => form[k] !== state.form![k]);
      if (searchChanged) return { ...state, form, outbound: null, inbound: null };
      if (form.returnDay !== state.form.returnDay) return { ...state, form, inbound: null };
      return { ...state, form };
    }

    case 'choose':
      if (action.leg === 'out') {
        // A return chosen earlier survives only if it still leaves after this outbound lands.
        const inbound = state.inbound && !returnTooEarly(action.selection.flight, state.inbound.flight) ? state.inbound : null;
        return { ...state, outbound: action.selection, inbound };
      }
      if (state.form?.tripType === 'oneway') return state;
      if (state.outbound && returnTooEarly(state.outbound.flight, action.selection.flight)) return state;
      return { ...state, inbound: action.selection };

    case 'clear':
      return action.leg === 'out' ? { ...state, outbound: null } : { ...state, inbound: null };

    case 'reset':
      return EMPTY_DRAFT;
  }
}

export function fareOf(sel: FlightSelection): FlightFare {
  return sel.flight.fares.find((f) => f.id === sel.fareId) ?? sel.flight.fares[0];
}

/** Everything needed to review: an outbound, and a return too on a round trip. */
export function draftReady(d: FlightDraft): boolean {
  return !!d.form && !!d.outbound && (d.form.tripType === 'oneway' || !!d.inbound);
}

export interface DraftTotals {
  /** One passenger's fare on each leg. */
  outboundEach: number;
  inboundEach: number;
  /** Both legs for one passenger. */
  perPerson: number;
  /** Everyone, both legs. */
  total: number;
}

export function draftTotals(d: FlightDraft): DraftTotals {
  const outboundEach = d.outbound ? fareOf(d.outbound).priceCents : 0;
  const inboundEach = d.inbound && d.form?.tripType === 'round' ? fareOf(d.inbound).priceCents : 0;
  const perPerson = outboundEach + inboundEach;
  return { outboundEach, inboundEach, perPerson, total: perPerson * (d.form?.passengers ?? 1) };
}

/** The legs chosen, in flying order. */
export function chosenLegs(d: FlightDraft): FlightSelection[] {
  return [d.outbound, d.form?.tripType === 'round' ? d.inbound : null].filter((s): s is FlightSelection => !!s);
}

/* ───────────────────────────── Onto the plan ───────────────────────────── */

export type FlightItemDraft = Pick<
  ItineraryItem,
  'title' | 'emoji' | 'kind' | 'status' | 'day' | 'startTime' | 'durationMin' | 'location' | 'estCostCents' | 'costModel' | 'tags' | 'notes' | 'details'
>;

/**
 * A chosen flight as a plan item: a proposed 'transport' item tagged 'flight', on the day it
 * leaves, priced per person. It records the choice for the crew; it is not a reservation.
 */
export function flightItemDraft(sel: FlightSelection, passengers: number, sample: boolean): FlightItemDraft {
  const f: FlightOption = sel.flight;
  const fare = fareOf(sel);
  const who = `${passengers} ${passengers === 1 ? 'traveler' : 'travelers'}`;
  return {
    title: `Flight to ${f.to.city}`,
    emoji: '✈️',
    kind: 'transport',
    status: 'proposed',
    day: f.departDay,
    startTime: f.departTime,
    durationMin: f.durationMin,
    location: { name: endpointLabel(f.from), lat: f.from.lat, lng: f.from.lng },
    estCostCents: fare.priceCents,
    costModel: 'perPerson',
    tags: sample ? ['flight', 'sample-listing'] : ['flight'],
    notes: `${f.airline} ${f.flightNumber} · ${stopsLabel(f)} · ${fare.name} fare for ${who}.${sample ? ' Sample flight — not a real reservation.' : ''}`,
    details: {
      provider: f.airline,
      flight: {
        airline: f.airline,
        number: f.flightNumber,
        fromCode: f.from.code,
        fromCity: f.from.city,
        toCode: f.to.code,
        toCity: f.to.city,
        arriveDay: f.arriveDay,
        arriveTime: f.arriveTime,
        stops: f.stops,
        via: f.layovers.map((l) => endpointShort(l.at)),
        fare: fare.name,
        cabin: f.cabin,
        passengers,
      },
    },
  };
}

/* ───────────────────────────── Plans a flight makes impossible ───────────────────────────── */

/** A plan this close to the trip's centre counts as "at the destination". */
const AT_DESTINATION_KM = 150;

const when = (day: string, time: string) => `${day} ${time}`;

/**
 * Plans the people on a flight can't make. A flight into the trip misses everything before it
 * lands; a flight leaving the trip (it departs near the destination) misses everything after it
 * takes off. Times compare as local times at the destination, which is what plans use.
 */
export function plansMissedByFlight(flight: ItineraryItem, items: ItineraryItem[], tripCenter: { lat: number; lng: number } | null): ItineraryItem[] {
  const info = flight.details?.flight;
  if (!isFlight(flight) || !info || !flight.day || !flight.startTime || !tripCenter || !hasCoords(flight.location)) return [];
  const leaving = haversineKm(flight.location, tripCenter) < AT_DESTINATION_KM;
  const lands = when(info.arriveDay, info.arriveTime);
  const leaves = when(flight.day, flight.startTime);
  return items.filter((i) => isSequenced(i) && (leaving ? when(i.day, i.startTime) >= leaves : when(i.day, i.startTime) < lands));
}

/** For each plan a flight on the trip makes impossible, the flight that does. */
export function flightClashes(items: ItineraryItem[], tripCenter: { lat: number; lng: number } | null): Map<string, ItineraryItem> {
  const out = new Map<string, ItineraryItem>();
  for (const f of items.filter((i) => isFlight(i) && i.status !== 'cancelled')) {
    for (const missed of plansMissedByFlight(f, items, tripCenter)) if (!out.has(missed.id)) out.set(missed.id, f);
  }
  return out;
}
