import type { CoverKey } from './index';

/**
 * Travel-booking models. Pure TypeScript, like the rest of `models`.
 * Money is integer CENTS; days are ISO `YYYY-MM-DD`.
 */

/** A hotel room, or a short-term rental (apartment, house, guesthouse). */
export type StayKind = 'hotel' | 'rental';

export interface StayListing {
  id: string;
  kind: StayKind;
  name: string;
  /** The part of town, shown under the name. */
  area: string;
  lat: number;
  lng: number;
  /** Price of the whole room or place for one night. */
  nightlyCents: number;
  /** Guest rating out of 5, one decimal place. */
  rating: number;
  reviews: number;
  /** How many guests it sleeps. */
  sleeps: number;
  /** Bundled photo used as the thumbnail. */
  coverKey: CoverKey;
  perks: string[];
  /** Where the listing came from ("Sample listing", or a real provider's name). */
  source: string;
}

export interface StayQuery {
  destination: string;
  lat: number;
  lng: number;
  checkIn: string;
  checkOut: string;
  guests: number;
}

export type StaySort = 'recommended' | 'price' | 'rating';

export interface StayFilters {
  kind: 'all' | StayKind;
  /** Hide anything above this nightly price. null = any price. */
  maxNightlyCents: number | null;
  /** Hide anything rated below this. null = any rating. */
  minRating: number | null;
  sort: StaySort;
}

/** The part of the map on screen. Same shape the map component uses. */
export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

/* ───────────────────────────── Flights ───────────────────────────── */

export interface Airport {
  code: string;
  city: string;
  lat: number;
  lng: number;
  /** Standard-time offset from UTC, in hours (may be fractional, e.g. 5.5). */
  tz: number;
  /** A large airport with long-haul nonstops. */
  hub: boolean;
}

/** One end of a flight: the place picked, with the nearest airport's code when there is one. */
export interface FlightEndpoint {
  code: string | null;
  city: string;
  lat: number;
  lng: number;
  tz: number;
}

export type Cabin = 'economy' | 'premium' | 'business';
export type FareId = 'saver' | 'standard' | 'flex';

export interface FlightFare {
  id: FareId;
  name: string;
  /** Price for one passenger, one way. */
  priceCents: number;
  bags: string;
  changes: string;
  refundable: boolean;
}

/** One plane: times are local to the airport they happen at. */
export interface FlightSegment {
  flightNumber: string;
  from: FlightEndpoint;
  to: FlightEndpoint;
  departDay: string;
  departTime: string;
  arriveDay: string;
  arriveTime: string;
  durationMin: number;
}

/** A way to get from A to B on one day: one plane, or several with layovers between. */
export interface FlightOption {
  id: string;
  airline: string;
  /** The first segment's number. */
  flightNumber: string;
  from: FlightEndpoint;
  to: FlightEndpoint;
  departDay: string;
  departTime: string;
  arriveDay: string;
  arriveTime: string;
  /** Door to door: first take-off to last landing, layovers included. */
  durationMin: number;
  stops: number;
  segments: FlightSegment[];
  layovers: { at: FlightEndpoint; minutes: number }[];
  /** Cheapest first. */
  fares: FlightFare[];
  seatsLeft: number;
  cabin: Cabin;
  source: string;
}

export interface FlightQuery {
  from: FlightEndpoint;
  to: FlightEndpoint;
  day: string;
  passengers: number;
  cabin: Cabin;
}

export type FlightStops = 'any' | 'nonstop' | 'max1';
export type DepartWindow = 'any' | 'morning' | 'afternoon' | 'evening' | 'night';
export type FlightSort = 'best' | 'price' | 'duration' | 'departure';

export interface FlightFilters {
  stops: FlightStops;
  window: DepartWindow;
  /** Hide flights whose cheapest fare is above this. null = any price. */
  maxPriceCents: number | null;
  sort: FlightSort;
}

export type TripType = 'round' | 'oneway';
export type FlightLeg = 'out' | 'back';

/** What the traveler has asked for. */
export interface FlightForm {
  from: FlightEndpoint | null;
  to: FlightEndpoint | null;
  tripType: TripType;
  departDay: string;
  returnDay: string;
  passengers: number;
  cabin: Cabin;
}

export interface FlightSelection {
  flight: FlightOption;
  fareId: FareId;
}
