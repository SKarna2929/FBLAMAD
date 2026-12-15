import { AIRPORTS } from '@/data/airports';
import { fromUtcMin, MIN_FLY_KM, toUtcMin } from '@/logic/flightSearch';
import { haversineKm } from '@/logic/geo';
import type { Airport, Cabin, FlightEndpoint, FlightFare, FlightOption, FlightQuery, FlightSegment } from '@/models/booking';

/**
 * Sample flights for the demo: believable schedules between any two places, made up on the
 * device, so flight search can be shown with no network, no API key and no account. The same
 * search always returns the same flights.
 *
 * The airlines are invented on purpose — a made-up flight must never look like a real carrier's.
 * Flight time comes from the great-circle distance (cruise plus taxi and climb), local times
 * from each airport's time zone, and prices from distance, cabin and a little noise.
 */

const AIRLINES = [
  { name: 'Skylark Air', short: 'Skylark', factor: 0.92 },
  { name: 'Northwind Airways', short: 'Northwind', factor: 1.08 },
  { name: 'Bluefin Air', short: 'Bluefin', factor: 0.86 },
  { name: 'Lumen Airways', short: 'Lumen', factor: 1.15 },
  { name: 'Paper Crane Air', short: 'Crane', factor: 1.0 },
];

const SLOTS = ['06:10', '07:35', '08:50', '10:15', '11:40', '13:05', '14:30', '15:55', '17:20', '18:45', '20:10', '21:35', '23:00'];
const CABIN_FACTOR: Record<Cabin, number> = { economy: 1, premium: 1.75, business: 3.4 };

/** Small deterministic generator (mulberry32), seeded from the search. */
function seeded(seed: string): () => number {
  let h = 1779033703;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gate to gate: cruise at about 810 km/h plus 40 minutes of taxi, climb and descent, in 5-minute steps. */
export function blockMinutes(km: number): number {
  return Math.round((km / 13.5 + 40) / 5) * 5;
}

function isHub(e: FlightEndpoint): boolean {
  return !!e.code && AIRPORTS.some((a) => a.code === e.code && a.hub);
}

function asEndpoint(a: Airport): FlightEndpoint {
  return { code: a.code, city: a.city, lat: a.lat, lng: a.lng, tz: a.tz };
}

/** Big airports that make sense to change planes at: well away from both ends, little detour. */
function connectionHubs(from: FlightEndpoint, to: FlightEndpoint, direct: number): Airport[] {
  return AIRPORTS.filter((a) => a.hub && a.code !== from.code && a.code !== to.code && haversineKm(a, from) > 300 && haversineKm(a, to) > 300)
    .map((a) => ({ a, detour: haversineKm(from, a) + haversineKm(a, to) - direct }))
    .filter((x) => x.detour < direct * 0.35 + 400)
    .sort((x, y) => x.detour - y.detour)
    .slice(0, 3)
    .map((x) => x.a);
}

/** One plane. `extraMin` varies taxi and routing a little, so not every flight on a route takes exactly as long. */
function segment(flightNumber: string, from: FlightEndpoint, to: FlightEndpoint, departUtcMin: number, extraMin = 0): FlightSegment {
  const durationMin = blockMinutes(haversineKm(from, to)) + extraMin;
  const dep = fromUtcMin(departUtcMin, from.tz);
  const arr = fromUtcMin(departUtcMin + durationMin, to.tz);
  return { flightNumber, from, to, departDay: dep.day, departTime: dep.time, arriveDay: arr.day, arriveTime: arr.time, durationMin };
}

function fares(baseDollars: number): FlightFare[] {
  const cents = (d: number) => Math.max(1, Math.round(d)) * 100;
  return [
    { id: 'saver', name: 'Saver', priceCents: cents(baseDollars), bags: 'Personal item only', changes: 'No changes', refundable: false },
    { id: 'standard', name: 'Standard', priceCents: cents(baseDollars * 1.12 + 30), bags: 'Carry-on + 1 checked bag', changes: 'Change for a fee', refundable: false },
    { id: 'flex', name: 'Flex', priceCents: cents(baseDollars * 1.38 + 60), bags: 'Carry-on + 2 checked bags', changes: 'Free changes', refundable: true },
  ];
}

export function sampleFlights(q: FlightQuery): FlightOption[] {
  const km = haversineKm(q.from, q.to);
  if (km < MIN_FLY_KM) return [];
  const rand = seeded(`${q.from.city}|${q.from.lat.toFixed(2)}|${q.to.city}|${q.to.lat.toFixed(2)}|${q.day}|${q.cabin}`);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];

  const nonstopOk = km <= 2500 || (isHub(q.from) && isHub(q.to) && km <= 13500);
  const hubs = connectionHubs(q.from, q.to, km);
  const nonstops = nonstopOk ? (km <= 2500 ? 6 : 4) : 0;
  const connecting = hubs.length === 0 ? 0 : nonstopOk ? 3 : 6;
  // Somewhere with no sensible connection still gets a few direct options.
  const plan: ('direct' | Airport)[] = [...Array<'direct'>(nonstops || (connecting ? 0 : 4)).fill('direct'), ...Array.from({ length: connecting }, (_u, i) => hubs[i % hubs.length])];

  const slots = [...SLOTS].sort(() => rand() - 0.5).slice(0, plan.length).sort();
  const cabinFactor = CABIN_FACTOR[q.cabin];

  return plan.map((route, i): FlightOption => {
    const airline = pick(AIRLINES);
    const jitter = Math.round((rand() * 20) / 5) * 5;
    const departLocal = slots[i].replace(/:(\d\d)$/, (_m, mm: string) => `:${String(Math.min(55, Number(mm) + jitter)).padStart(2, '0')}`);
    const start = toUtcMin(q.day, departLocal, q.from.tz);
    const number = (n: number) => `${airline.short} ${n}`;
    const extra = () => Math.floor(rand() * 4) * 5;
    const first = 100 + Math.floor(rand() * 800);

    let segments: FlightSegment[];
    let layovers: FlightOption['layovers'] = [];
    if (route === 'direct') {
      segments = [segment(number(first), q.from, q.to, start, extra())];
    } else {
      const hub = asEndpoint(route);
      const leg1 = segment(number(first), q.from, hub, start, extra());
      const wait = 60 + Math.round((rand() * 150) / 5) * 5;
      const leg2 = segment(number(first + 1 + Math.floor(rand() * 60)), hub, q.to, toUtcMin(leg1.arriveDay, leg1.arriveTime, hub.tz) + wait, extra());
      segments = [leg1, leg2];
      layovers = [{ at: hub, minutes: wait }];
    }
    const last = segments[segments.length - 1];
    const durationMin = toUtcMin(last.arriveDay, last.arriveTime, q.to.tz) - start;
    const departMin = Number(departLocal.slice(0, 2)) * 60 + Number(departLocal.slice(3));
    const redEye = departMin < 7 * 60 || departMin >= 21 * 60;
    const dollars = (45 + km * 0.09) * airline.factor * (layovers.length ? 0.9 : 1.12) * (redEye ? 0.9 : 1) * (0.9 + rand() * 0.24) * cabinFactor;

    return {
      id: `fl-${q.day}-${i + 1}`,
      airline: airline.name,
      flightNumber: segments[0].flightNumber,
      from: q.from,
      to: q.to,
      departDay: segments[0].departDay,
      departTime: segments[0].departTime,
      arriveDay: last.arriveDay,
      arriveTime: last.arriveTime,
      durationMin,
      stops: layovers.length,
      segments,
      layovers,
      fares: fares(dollars),
      seatsLeft: 1 + Math.floor(rand() * 9),
      cabin: q.cabin,
      source: 'Sample flight',
    };
  });
}
