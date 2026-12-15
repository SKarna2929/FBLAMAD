import type { ItineraryItem, Trip } from '@/models';
import type { FlightSelection, StayListing, StayQuery } from '@/models/booking';
import { flightItemDraft } from '@/logic/flightBooking';
import { stayNights, stayTotalCents } from '@/logic/staySearch';
import { saveItem, validateItem } from '@/services/itineraryService';
import { ActionError } from '@/services/me';
import type { BookingProvider } from './provider';
import { sampleProvider } from './sampleProvider';

/**
 * The provider the app searches with. It is the sample provider until a real travel API sits
 * behind our own server; swapping it is a one-line change here.
 */
export const bookingProvider: BookingProvider = sampleProvider;

/**
 * Puts a chosen stay on the trip's plan as a proposed lodging item, so the crew can see it, weigh
 * in and split the cost. This records a choice; it does not reserve or pay for anything.
 */
export function addStayToPlan(trip: Trip, listing: StayListing, query: StayQuery): ItineraryItem {
  const nights = stayNights(query.checkIn, query.checkOut);
  return saveItem(trip, {
    title: listing.name,
    emoji: listing.kind === 'hotel' ? '🏨' : '🏡',
    kind: 'lodging',
    status: 'proposed',
    day: query.checkIn,
    endDay: query.checkOut,
    startTime: '15:00',
    durationMin: 30,
    location: { name: listing.area, lat: listing.lat, lng: listing.lng },
    estCostCents: stayTotalCents(listing, nights),
    costModel: 'shared',
    tags: bookingProvider.sample ? ['sample-listing'] : [],
    notes: `${listing.kind === 'hotel' ? 'Hotel' : 'Rental'} · sleeps ${listing.sleeps} · rated ${listing.rating.toFixed(1)} from ${listing.reviews} reviews. ${listing.source}${bookingProvider.sample ? ' — not a real reservation.' : '.'}`,
    details: { provider: listing.source, checkInTime: '15:00', checkOutTime: '11:00' },
  });
}

/**
 * Puts the chosen flights on the trip's plan as proposed flights, one item per leg. Every leg is
 * checked before any is saved, so a round trip is never left half added. This records the choice
 * for the crew; it does not reserve or pay for anything.
 */
export function addFlightsToPlan(trip: Trip, legs: FlightSelection[], passengers: number): ItineraryItem[] {
  const drafts = legs.map((leg) => flightItemDraft(leg, passengers, bookingProvider.sample));
  for (const d of drafts) {
    // Flights skip the overlap checks, so the other plan items don't matter here.
    const problem = validateItem(trip, d, []);
    if (problem) throw new ActionError(problem);
  }
  return drafts.map((d) => saveItem(trip, d));
}
