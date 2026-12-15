import { create } from 'zustand';

import { DraftAction, draftReducer, EMPTY_DRAFT, FlightDraft } from '@/logic/flightBooking';

/**
 * The flight-booking flow in progress. It outlives any one screen, so search → results → review
 * all read and change the same draft; the rules for every change are in logic/flightBooking.
 */
export const useFlightDraft = create<FlightDraft & { dispatch: (action: DraftAction) => void }>((set, get) => ({
  ...EMPTY_DRAFT,
  dispatch: (action) => {
    const { tripId, form, outbound, inbound } = get();
    set(draftReducer({ tripId, form, outbound, inbound }, action));
  },
}));
