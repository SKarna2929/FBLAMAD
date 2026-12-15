import { useEffect, useMemo, useState } from 'react';

import { applyFlightFilters, DEFAULT_FLIGHT_FILTERS, flightBadges, priceCaps, returnTooEarly } from '@/logic/flightSearch';
import type { FlightFilters, FlightLeg, FlightOption, FlightQuery } from '@/models/booking';
import { bookingProvider } from '@/services/booking';
import { useFlightDraft } from '@/stores/flightDraftStore';

export interface FlightResults {
  query: FlightQuery | null;
  status: 'loading' | 'ready' | 'error';
  /** Flights that pass the filters, in order. */
  visible: FlightOption[];
  /** Flights that could be chosen, before filtering. */
  total: number;
  /** Return flights hidden because they leave before the chosen outbound lands. */
  hiddenEarly: number;
  filters: FlightFilters;
  setFilters: (next: FlightFilters) => void;
  badges: ReturnType<typeof flightBadges>;
  caps: number[];
  retry: () => void;
  sample: boolean;
}

/**
 * ViewModel for one leg's results: builds the query from the draft (the return flies the route
 * the other way), runs it, drops returns that would leave before the outbound lands, and applies
 * the filters.
 */
export function useFlightResults(leg: FlightLeg): FlightResults {
  const form = useFlightDraft((s) => s.form);
  const outbound = useFlightDraft((s) => s.outbound);
  const [filters, setFilters] = useState<FlightFilters>(DEFAULT_FLIGHT_FILTERS);
  const [attempt, setAttempt] = useState(0);

  const from = leg === 'out' ? form?.from : form?.to;
  const to = leg === 'out' ? form?.to : form?.from;
  const day = leg === 'out' ? form?.departDay : form?.returnDay;
  const passengers = form?.passengers ?? 1;
  const cabin = form?.cabin ?? 'economy';

  const query = useMemo<FlightQuery | null>(() => (from && to && day ? { from, to, day, passengers, cabin } : null), [from, to, day, passengers, cabin]);
  // Each result remembers which search it answers, so a newer search shows "loading" without
  // the effect having to reset state.
  const key = query ? `${JSON.stringify([query.from, query.to, query.day, query.cabin])}|${attempt}` : '';
  const [result, setResult] = useState<{ key: string; status: 'ready' | 'error'; flights: FlightOption[] } | null>(null);

  useEffect(() => {
    if (!query) return undefined;
    let alive = true;
    bookingProvider
      .searchFlights(query)
      .then((flights) => {
        if (alive) setResult({ key, status: 'ready', flights });
      })
      .catch(() => {
        if (alive) setResult({ key, status: 'error', flights: [] });
      });
    return () => {
      alive = false;
    };
  }, [query, key]);

  const current = result && result.key === key ? result : null;
  const all = useMemo(() => current?.flights ?? [], [current]);
  const eligible = useMemo(() => (leg === 'back' && outbound ? all.filter((f) => !returnTooEarly(outbound.flight, f)) : all), [all, leg, outbound]);
  const visible = useMemo(() => applyFlightFilters(eligible, filters), [eligible, filters]);
  const badges = useMemo(() => flightBadges(eligible), [eligible]);
  const caps = useMemo(() => priceCaps(eligible), [eligible]);

  return {
    query,
    status: current ? current.status : 'loading',
    visible,
    total: eligible.length,
    hiddenEarly: all.length - eligible.length,
    filters,
    setFilters,
    badges,
    caps,
    retry: () => setAttempt((n) => n + 1),
    sample: bookingProvider.sample,
  };
}
