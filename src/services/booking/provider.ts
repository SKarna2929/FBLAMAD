import type { FlightOption, FlightQuery, StayListing, StayQuery } from '@/models/booking';

/**
 * Where listings come from. Screens only ever talk to this interface, so the sample provider can
 * be swapped for a real one without touching the UI.
 *
 * A real provider must call OUR server, never a travel API directly: partner API keys cannot ship
 * inside an app, and prices have to be re-checked server-side at the moment of booking.
 */
export interface BookingProvider {
  /** Shown beside results ("Sample listings"). */
  label: string;
  /** True when the listings are made up for the demo and cannot actually be booked. */
  sample: boolean;
  searchStays(query: StayQuery): Promise<StayListing[]>;
  /** One-way flights for one day. A return trip searches each direction separately. */
  searchFlights(query: FlightQuery): Promise<FlightOption[]>;
}
