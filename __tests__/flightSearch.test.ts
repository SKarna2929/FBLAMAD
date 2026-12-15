import { AIRPORTS } from '@/data/airports';
import { chosenLegs, draftReady, draftReducer, draftTotals, EMPTY_DRAFT, FlightDraft, flightClashes, flightItemDraft, plansMissedByFlight } from '@/logic/flightBooking';
import {
  activeFlightFilterCount,
  applyFlightFilters,
  arriveUtc,
  DEFAULT_FLIGHT_FILTERS,
  departUtc,
  endpointFor,
  firstFormError,
  flightBadges,
  fromUtcMin,
  lowestFareCents,
  priceCaps,
  returnTooEarly,
  stopsLabel,
  toUtcMin,
  validateFlightForm,
} from '@/logic/flightSearch';
import { findIssues, isFlight, isSequenced } from '@/logic/schedule';
import type { FlightForm, FlightOption, FlightQuery } from '@/models/booking';
import { blockMinutes, sampleFlights } from '@/services/booking/sampleFlights';
import { Validator } from '@/services/validator';
import { item } from './factories';

const ROME = endpointFor({ name: 'Rome', lat: 41.9028, lng: 12.4964 }, AIRPORTS);
const KYOTO = endpointFor({ name: 'Kyoto', lat: 35.0116, lng: 135.7681 }, AIRPORTS);
const NYC = endpointFor({ name: 'New York City', lat: 40.7128, lng: -74.006 }, AIRPORTS);
const PARIS = endpointFor({ name: 'Paris', lat: 48.8566, lng: 2.3522 }, AIRPORTS);
const SANTORINI = endpointFor({ name: 'Santorini', lat: 36.3932, lng: 25.4615 }, AIRPORTS);
const TRIP = { startDate: '2026-11-16', endDate: '2026-11-21' };
const q = (from: FlightQuery['from'], to: FlightQuery['to'], day = '2026-11-16'): FlightQuery => ({ from, to, day, passengers: 2, cabin: 'economy' });

describe('time zones', () => {
  test('local time round-trips through UTC, across midnight and at fractional offsets', () => {
    for (const [day, time, tz] of [
      ['2026-11-16', '09:30', 9],
      ['2026-11-16', '23:50', -5],
      ['2026-11-16', '00:10', 5.5],
      ['2026-12-31', '23:59', 5.75],
    ] as const) {
      expect(fromUtcMin(toUtcMin(day, time, tz), tz)).toEqual({ day, time });
    }
  });

  test('the same instant reads differently in different zones', () => {
    const utc = toUtcMin('2026-11-16', '23:00', 1); // 11 PM in Rome
    expect(fromUtcMin(utc, 9)).toEqual({ day: '2026-11-17', time: '07:00' }); // 7 AM next day in Kyoto
    expect(fromUtcMin(utc, -5)).toEqual({ day: '2026-11-16', time: '17:00' }); // 5 PM in New York
  });
});

describe('finding airports', () => {
  test('a place near an airport takes its code and time zone, but keeps its own name', () => {
    expect(KYOTO).toMatchObject({ code: 'KIX', city: 'Kyoto', tz: 9 });
    expect(ROME).toMatchObject({ code: 'FCO', city: 'Rome', tz: 1 });
    expect(NYC).toMatchObject({ code: 'JFK', tz: -5 });
  });

  test('a place far from every airport has no code and a time zone from its longitude', () => {
    const remote = endpointFor({ name: 'Middle of the Pacific', lat: 0, lng: -140 }, AIRPORTS);
    expect(remote.code).toBeNull();
    expect(remote.tz).toBe(-9);
  });
});

describe('sample flights', () => {
  const romeKyoto = sampleFlights(q(ROME, KYOTO));

  test('the same search always returns the same flights, with unique ids', () => {
    expect(sampleFlights(q(ROME, KYOTO))).toEqual(romeKyoto);
    expect(new Set(romeKyoto.map((f) => f.id)).size).toBe(romeKyoto.length);
    expect(romeKyoto.length).toBeGreaterThanOrEqual(4);
  });

  test('places too close together get no flights', () => {
    const tivoli = endpointFor({ name: 'Tivoli', lat: 41.96, lng: 12.8 }, AIRPORTS);
    expect(sampleFlights(q(ROME, tivoli))).toEqual([]);
  });

  test('every flight leaves on the searched day and its times agree with its duration', () => {
    for (const f of romeKyoto) {
      expect(f.departDay).toBe('2026-11-16');
      expect(arriveUtc(f) - departUtc(f)).toBe(f.durationMin);
      expect(f.from).toEqual(ROME);
      expect(f.to).toEqual(KYOTO);
    }
  });

  test('connections chain: each plane leaves after the last one lands, by the layover', () => {
    for (const f of romeKyoto.filter((x) => x.stops > 0)) {
      expect(f.segments).toHaveLength(f.stops + 1);
      f.segments.slice(1).forEach((seg, i) => {
        const prev = f.segments[i];
        expect(seg.from).toEqual(prev.to);
        const landed = toUtcMin(prev.arriveDay, prev.arriveTime, prev.to.tz);
        expect(toUtcMin(seg.departDay, seg.departTime, seg.from.tz) - landed).toBe(f.layovers[i].minutes);
      });
      expect(f.layovers.every((l) => l.minutes >= 60)).toBe(true);
    }
  });

  test('flight time grows with distance and looks realistic', () => {
    const short = Math.min(...sampleFlights(q(ROME, PARIS)).map((f) => f.durationMin));
    const long = Math.min(...romeKyoto.map((f) => f.durationMin));
    expect(short).toBeGreaterThan(90);
    expect(short).toBeLessThan(180);
    expect(long).toBeGreaterThan(11 * 60);
    expect(long).toBeLessThan(16 * 60);
    expect(blockMinutes(1000)).toBeLessThan(blockMinutes(5000));
  });

  test('a small island airport has no long-haul nonstops', () => {
    const flights = sampleFlights(q(SANTORINI, NYC));
    expect(flights.length).toBeGreaterThan(0);
    expect(flights.every((f) => f.stops >= 1)).toBe(true);
  });

  test('fares are whole dollars, cheapest first; business costs more than economy', () => {
    for (const f of romeKyoto) {
      const prices = f.fares.map((x) => x.priceCents);
      expect(prices.every((p) => Number.isInteger(p) && p % 100 === 0 && p > 0)).toBe(true);
      expect([...prices].sort((a, b) => a - b)).toEqual(prices);
      expect(f.fares.map((x) => x.id)).toEqual(['saver', 'standard', 'flex']);
    }
    const business = sampleFlights({ ...q(ROME, KYOTO), cabin: 'business' });
    const cheapest = (list: FlightOption[]) => Math.min(...list.map(lowestFareCents));
    expect(cheapest(business)).toBeGreaterThan(cheapest(romeKyoto) * 2);
  });

  test('the airlines are made up', () => {
    const names = new Set(romeKyoto.map((f) => f.airline));
    for (const n of names) expect(['Skylark Air', 'Northwind Airways', 'Bluefin Air', 'Lumen Airways', 'Paper Crane Air']).toContain(n);
    expect(romeKyoto.every((f) => f.source === 'Sample flight')).toBe(true);
  });
});

describe('labels', () => {
  test('stops read naturally', () => {
    expect(stopsLabel({ stops: 0, layovers: [] })).toBe('Nonstop');
    expect(stopsLabel({ stops: 1, layovers: [{ at: { code: 'IST', city: 'Istanbul', lat: 0, lng: 0, tz: 3 }, minutes: 90 }] })).toBe('1 stop · IST');
  });
});

describe('filters and sorting', () => {
  const flights = sampleFlights(q(ROME, KYOTO));
  const ids = (list: FlightOption[]) => list.map((f) => f.id);

  test('with no filters every flight is kept', () => {
    expect(ids(applyFlightFilters(flights, DEFAULT_FLIGHT_FILTERS)).sort()).toEqual(ids(flights).sort());
  });

  test('stops, departure time and price each narrow the list', () => {
    expect(applyFlightFilters(flights, { ...DEFAULT_FLIGHT_FILTERS, stops: 'nonstop' }).every((f) => f.stops === 0)).toBe(true);
    const morning = applyFlightFilters(flights, { ...DEFAULT_FLIGHT_FILTERS, window: 'morning' });
    expect(morning.every((f) => f.departTime >= '06:00' && f.departTime < '12:00')).toBe(true);
    const cap = lowestFareCents([...flights].sort((a, b) => lowestFareCents(a) - lowestFareCents(b))[1]);
    const cheap = applyFlightFilters(flights, { ...DEFAULT_FLIGHT_FILTERS, maxPriceCents: cap });
    expect(cheap.length).toBeGreaterThanOrEqual(2);
    expect(cheap.every((f) => lowestFareCents(f) <= cap)).toBe(true);
  });

  test('each sort orders the list as its name says', () => {
    const byPrice = applyFlightFilters(flights, { ...DEFAULT_FLIGHT_FILTERS, sort: 'price' }).map(lowestFareCents);
    expect([...byPrice].sort((a, b) => a - b)).toEqual(byPrice);
    const byTime = applyFlightFilters(flights, { ...DEFAULT_FLIGHT_FILTERS, sort: 'duration' }).map((f) => f.durationMin);
    expect([...byTime].sort((a, b) => a - b)).toEqual(byTime);
    const byDeparture = applyFlightFilters(flights, { ...DEFAULT_FLIGHT_FILTERS, sort: 'departure' }).map((f) => f.departTime);
    expect([...byDeparture].sort()).toEqual(byDeparture);
  });

  test('filtering never changes the list it was given', () => {
    const before = ids(flights);
    applyFlightFilters(flights, { ...DEFAULT_FLIGHT_FILTERS, sort: 'price' });
    expect(ids(flights)).toEqual(before);
  });

  test('the filter count ignores the sort order', () => {
    expect(activeFlightFilterCount({ ...DEFAULT_FLIGHT_FILTERS, sort: 'price' })).toBe(0);
    expect(activeFlightFilterCount({ stops: 'nonstop', window: 'evening', maxPriceCents: 50000, sort: 'best' })).toBe(3);
  });

  test('the cheapest and the fastest flights are badged', () => {
    const badges = flightBadges(flights);
    const cheapest = [...flights].sort((a, b) => lowestFareCents(a) - lowestFareCents(b))[0];
    const fastest = [...flights].sort((a, b) => a.durationMin - b.durationMin)[0];
    expect(badges[cheapest.id]).toContain('Cheapest');
    expect(lowestFareCents(cheapest)).toBe(Math.min(...flights.map(lowestFareCents)));
    expect(flights.find((f) => badges[f.id]?.includes('Fastest'))!.durationMin).toBe(fastest.durationMin);
  });

  test('price limits fit the results: rising, whole $50, below the dearest flight', () => {
    const caps = priceCaps(flights);
    const max = Math.max(...flights.map(lowestFareCents));
    expect(caps.length).toBeGreaterThan(0);
    expect([...caps].sort((a, b) => a - b)).toEqual(caps);
    expect(caps.every((c) => c % 5000 === 0 && c < max)).toBe(true);
    expect(priceCaps(flights.slice(0, 2))).toEqual([]);
  });
});

describe('the search form', () => {
  const form: FlightForm = { from: ROME, to: KYOTO, tripType: 'round', departDay: '2026-11-16', returnDay: '2026-11-21', passengers: 2, cabin: 'economy' };

  test('a complete form has no problems', () => {
    expect(firstFormError(validateFlightForm(form, TRIP))).toBeNull();
  });

  test('missing places, places too close, and dates outside the trip are each caught', () => {
    expect(validateFlightForm({ ...form, from: null }, TRIP).from).toMatch(/flying from/);
    expect(validateFlightForm({ ...form, to: endpointFor({ name: 'Ostia', lat: 41.73, lng: 12.28 }, AIRPORTS) }, TRIP).to).toMatch(/too close/);
    expect(validateFlightForm({ ...form, departDay: '2026-11-10' }, TRIP).depart).toMatch(/Nov 15 and Nov 22/);
    expect(validateFlightForm({ ...form, returnDay: '2026-11-15' }, TRIP).return).toMatch(/before the departure/);
    expect(validateFlightForm({ ...form, returnDay: '2026-11-25' }, TRIP).return).toBeDefined();
    expect(validateFlightForm({ ...form, passengers: 10 }, TRIP).passengers).toBeDefined();
  });

  test('a day either side of the trip is allowed, and one-way trips ignore the return', () => {
    expect(firstFormError(validateFlightForm({ ...form, departDay: '2026-11-15', returnDay: '2026-11-22' }, TRIP))).toBeNull();
    expect(firstFormError(validateFlightForm({ ...form, tripType: 'oneway', returnDay: '2026-11-01' }, TRIP))).toBeNull();
  });

  test('a day that has already passed cannot be searched, and a trip that is over has nothing left', () => {
    expect(validateFlightForm({ ...form, departDay: '2026-11-16' }, TRIP, '2026-11-18').depart).toMatch(/Nov 18 and Nov 22/);
    expect(firstFormError(validateFlightForm({ ...form, departDay: '2026-11-18' }, TRIP, '2026-11-18'))).toBeNull();
    expect(validateFlightForm({ ...form, departDay: '2026-11-22', returnDay: '2026-11-22' }, TRIP, '2026-11-22').depart).toBeUndefined();
    expect(validateFlightForm(form, TRIP, '2026-11-25').depart).toMatch(/trip is over/);
  });

  test('problems are reported in the order the fields appear', () => {
    expect(firstFormError(validateFlightForm({ ...form, from: null, passengers: 0 }, TRIP))).toMatch(/flying from/);
  });
});

describe('the booking draft', () => {
  const form: FlightForm = { from: ROME, to: KYOTO, tripType: 'round', departDay: '2026-11-16', returnDay: '2026-11-21', passengers: 2, cabin: 'economy' };
  const out = sampleFlights(q(ROME, KYOTO, '2026-11-16'));
  const back = sampleFlights(q(KYOTO, ROME, '2026-11-21'));
  const started = draftReducer(EMPTY_DRAFT, { type: 'start', tripId: 't1', form });
  const withBoth: FlightDraft = draftReducer(draftReducer(started, { type: 'choose', leg: 'out', selection: { flight: out[0], fareId: 'standard' } }), { type: 'choose', leg: 'back', selection: { flight: back[0], fareId: 'saver' } });

  test('opening the same trip again resumes; another trip starts over', () => {
    expect(draftReducer(withBoth, { type: 'start', tripId: 't1', form: { ...form, passengers: 5 } })).toBe(withBoth);
    const other = draftReducer(withBoth, { type: 'start', tripId: 't2', form });
    expect(other.outbound).toBeNull();
    expect(other.tripId).toBe('t2');
  });

  test('a round trip is ready once both legs are chosen; a one-way once the outbound is', () => {
    expect(draftReady(started)).toBe(false);
    expect(draftReady(withBoth)).toBe(true);
    const oneWay = draftReducer(draftReducer(started, { type: 'edit', patch: { tripType: 'oneway' } }), { type: 'choose', leg: 'out', selection: { flight: out[0], fareId: 'saver' } });
    expect(draftReady(oneWay)).toBe(true);
    expect(chosenLegs(oneWay)).toHaveLength(1);
  });

  test('changing the route, date, travelers or cabin clears both choices; changing only the return clears the return', () => {
    for (const patch of [{ departDay: '2026-11-17' }, { passengers: 3 }, { cabin: 'business' as const }, { from: PARIS }, { tripType: 'oneway' as const }]) {
      const next = draftReducer(withBoth, { type: 'edit', patch });
      expect(next.outbound).toBeNull();
      expect(next.inbound).toBeNull();
    }
    const newReturn = draftReducer(withBoth, { type: 'edit', patch: { returnDay: '2026-11-20' } });
    expect(newReturn.outbound).not.toBeNull();
    expect(newReturn.inbound).toBeNull();
    expect(draftReducer(withBoth, { type: 'edit', patch: {} })).toEqual(withBoth);
  });

  test('moving the departure past the return moves the return along', () => {
    expect(draftReducer(started, { type: 'edit', patch: { departDay: '2026-11-22' } }).form!.returnDay).toBe('2026-11-22');
  });

  test('a return that leaves before the outbound lands is refused, and dropped if the outbound changes', () => {
    const sameDayBack = sampleFlights(q(KYOTO, ROME, '2026-11-16'));
    const tooEarly = sameDayBack.find((f) => returnTooEarly(out[0], f))!;
    expect(tooEarly).toBeDefined();
    const chosenOut = draftReducer(started, { type: 'choose', leg: 'out', selection: { flight: out[0], fareId: 'saver' } });
    expect(draftReducer(chosenOut, { type: 'choose', leg: 'back', selection: { flight: tooEarly, fareId: 'saver' } }).inbound).toBeNull();

    // Pick a return first, then an outbound that lands after it leaves: the return is dropped.
    const earlyReturnFirst = draftReducer(started, { type: 'choose', leg: 'back', selection: { flight: sameDayBack[0], fareId: 'saver' } });
    const lateOut = [...out].sort((a, b) => arriveUtc(b) - arriveUtc(a))[0];
    expect(returnTooEarly(lateOut, sameDayBack[0])).toBe(true);
    expect(draftReducer(earlyReturnFirst, { type: 'choose', leg: 'out', selection: { flight: lateOut, fareId: 'saver' } }).inbound).toBeNull();
  });

  test('totals add each leg’s chosen fare and multiply by travelers', () => {
    const t = draftTotals(withBoth);
    expect(t.outboundEach).toBe(out[0].fares[1].priceCents);
    expect(t.inboundEach).toBe(back[0].fares[0].priceCents);
    expect(t.perPerson).toBe(t.outboundEach + t.inboundEach);
    expect(t.total).toBe(t.perPerson * 2);
  });

  test('reset empties it', () => {
    expect(draftReducer(withBoth, { type: 'reset' })).toEqual(EMPTY_DRAFT);
  });
});

describe('flights on the plan', () => {
  const flight = sampleFlights(q(ROME, KYOTO))[0];
  const draft = flightItemDraft({ flight, fareId: 'flex' }, 3, true);

  test('a chosen flight becomes a proposed, per-person flight item on the day it leaves', () => {
    expect(draft).toMatchObject({ kind: 'transport', status: 'proposed', day: flight.departDay, startTime: flight.departTime, durationMin: flight.durationMin, costModel: 'perPerson', estCostCents: flight.fares[2].priceCents });
    expect(draft.title).toBe('Flight to Kyoto');
    expect(draft.tags).toEqual(['flight', 'sample-listing']);
    expect(draft.details?.flight).toMatchObject({ fromCode: 'FCO', toCode: 'KIX', fare: 'Flex', passengers: 3, arriveTime: flight.arriveTime });
    expect(draft.notes).toMatch(/not a real reservation/);
  });

  test('it passes the flight rules: a day of slack each side, long-haul length allowed', () => {
    expect(Validator.flightDay(draft.day, { startDate: draft.day!, endDate: '2026-11-21' })).toBeNull();
    expect(Validator.flightDay('2026-11-15', TRIP)).toBeNull();
    expect(Validator.flightDay('2026-11-14', TRIP)).toMatch(/between/);
    expect(Validator.flightDuration(draft.durationMin)).toBeNull();
    expect(Validator.flightDuration(37 * 60)).toMatch(/36 hours/);
  });

  test('flights are not checked for overlaps or walking time with the day’s plans', () => {
    const plane = item('plane', { kind: 'transport', tags: ['flight'], day: '2026-11-16', startTime: '10:00', durationMin: 780, location: { name: 'FCO · Rome', lat: ROME.lat, lng: ROME.lng } });
    const lunch = item('lunch', { day: '2026-11-16', startTime: '12:00', durationMin: 60 });
    expect(isFlight(plane)).toBe(true);
    expect(isSequenced(plane)).toBe(false);
    expect(findIssues([plane, lunch])).toEqual([]);
    expect(isFlight(item('taxi', { kind: 'transport', tags: [] }))).toBe(false);
  });

  test('a flight into the trip misses the plans before it lands; a flight home misses the plans after it leaves', () => {
    const ROME_CENTER = { lat: 41.9028, lng: 12.4964 };
    const AUSTIN = endpointFor({ name: 'Austin', lat: 30.2672, lng: -97.7431 }, AIRPORTS);
    const toRome = sampleFlights(q(AUSTIN, ROME, '2026-11-27')).find((f) => f.arriveDay === '2026-11-28')!;
    const fromRome = sampleFlights(q(ROME, AUSTIN, '2026-12-01'))[0];
    const asItem = (id: string, fl: FlightOption) => item(id, { ...flightItemDraft({ flight: fl, fareId: 'saver' }, 2, true) } as never);
    const inbound = asItem('in', toRome);
    const outbound = asItem('out', fromRome);
    const dinnerDay1 = item('dinner', { day: '2026-11-27', startTime: '19:00', durationMin: 90 });
    const beforeLanding = item('early', { day: '2026-11-28', startTime: toRome.arriveTime < '01:00' ? '00:00' : '00:30', durationMin: 20 });
    const afterLanding = item('museum', { day: '2026-11-28', startTime: '23:00', durationMin: 60 });
    const lastNight = item('farewell', { day: '2026-12-01', startTime: '23:30', durationMin: 20 });
    const all = [inbound, outbound, dinnerDay1, beforeLanding, afterLanding, lastNight];
    expect(plansMissedByFlight(inbound, all, ROME_CENTER).map((i) => i.id).sort()).toEqual(['dinner', 'early']);
    expect(plansMissedByFlight(outbound, all, ROME_CENTER).map((i) => i.id)).toEqual(fromRome.departTime <= '23:30' ? ['farewell'] : []);
    const clashes = flightClashes(all, ROME_CENTER);
    expect(clashes.get('dinner')?.id).toBe('in');
    expect(clashes.has('museum')).toBe(false);
    expect(plansMissedByFlight(dinnerDay1, all, ROME_CENTER)).toEqual([]);
    expect(plansMissedByFlight(inbound, all, null)).toEqual([]);
  });
});
