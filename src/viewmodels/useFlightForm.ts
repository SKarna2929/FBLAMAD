import { useEffect, useMemo, useState } from 'react';

import { AIRPORTS } from '@/data/airports';
import { todayIso } from '@/logic/dates';
import { endpointFor, endpointLabel, firstFormError, flightWindow, FlightFormErrors, MAX_PASSENGERS, validateFlightForm } from '@/logic/flightSearch';
import type { FlightEndpoint, FlightForm } from '@/models/booking';
import { appPrefs } from '@/services/appPrefs';
import { useFlightDraft } from '@/stores/flightDraftStore';
import { tripCenter } from './useStaySearch';
import type { TripData } from './useTripData';

export interface PlaceShortcut {
  label: string;
  sublabel: string;
  place: { name: string; lat: number; lng: number };
}

export interface FlightFormVM {
  /** null until the draft for this trip has been opened. */
  form: FlightForm | null;
  errors: FlightFormErrors;
  /** The first problem, in the order the steps ask for things. */
  problem: string | null;
  edit: (patch: Partial<FlightForm>) => void;
  /** Days flights can leave on: a day either side of the trip, never in the past. */
  first: string;
  last: string;
  /** Last trip's day, for the depart strip's end. */
  tripEnd: string;
  shortcuts: PlaceShortcut[];
  destName: string;
  /** Remember the departure for next time (called when a search runs). */
  rememberFrom: () => void;
}

/**
 * ViewModel for the flight search form. Opens the trip's flight draft (or picks it up where it was
 * left), fills "To" with the trip's destination and "From" with the last place flown from, and
 * validates the form with the same rules as the results and review screens.
 */
export function useFlightForm(data: TripData | null): FlightFormVM {
  const tripId = data?.trip.id ?? '';
  const form = useFlightDraft((s) => (s.tripId === tripId ? s.form : null));
  const dispatch = useFlightDraft((s) => s.dispatch);
  const [lastFrom, setLastFrom] = useState<FlightEndpoint | null>(null);

  const trip = data?.trip ?? null;
  const center = useMemo(() => (data ? tripCenter(data.trip, data.items) : null), [data]);
  const destName = trip ? (trip.place?.name ?? trip.destination.split(',')[0].trim()) : '';
  const crew = data?.members.length ?? 1;
  const today = todayIso();
  const defaults = useMemo<FlightForm | null>(() => {
    if (!trip) return null;
    // A trip already under way searches from today, not from a start day that has passed.
    const depart = today > trip.startDate ? today : trip.startDate;
    return {
      from: null,
      to: center ? endpointFor({ name: destName, lat: center.lat, lng: center.lng }, AIRPORTS) : null,
      tripType: 'round',
      departDay: depart,
      returnDay: trip.endDate > depart ? trip.endDate : depart,
      passengers: Math.min(MAX_PASSENGERS, Math.max(1, crew)),
      cabin: 'economy',
    };
  }, [trip, center, destName, crew, today]);

  // Open the draft for this trip (again, after a finished booking cleared it), then fill "From".
  const missing = form == null;
  useEffect(() => {
    if (!defaults || !missing) return undefined;
    dispatch({ type: 'start', tripId, form: defaults });
    let alive = true;
    void appPrefs.lastDeparture().then((e) => {
      if (!alive || !e) return;
      setLastFrom(e);
      const s = useFlightDraft.getState();
      if (s.tripId === tripId && s.form && !s.form.from) s.dispatch({ type: 'edit', patch: { from: e } });
    });
    return () => {
      alive = false;
    };
  }, [defaults, dispatch, tripId, missing]);

  const window = trip ? flightWindow(trip, today) : { first: today, last: today };
  const errors = form && trip ? validateFlightForm(form, trip, today) : {};
  return {
    form,
    errors,
    problem: form ? firstFormError(errors) : null,
    edit: (patch) => dispatch({ type: 'edit', patch }),
    first: window.first,
    last: window.last,
    tripEnd: trip && trip.endDate > window.first ? trip.endDate : window.first,
    destName,
    shortcuts: [
      ...(lastFrom ? [{ label: endpointLabel(lastFrom), sublabel: 'Where you flew from last time', place: { name: lastFrom.city, lat: lastFrom.lat, lng: lastFrom.lng } }] : []),
      ...(center ? [{ label: destName, sublabel: 'This trip’s destination', place: { name: destName, lat: center.lat, lng: center.lng } }] : []),
    ],
    rememberFrom: () => {
      if (form?.from) void appPrefs.setLastDeparture(form.from);
    },
  };
}
