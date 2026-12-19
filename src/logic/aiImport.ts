import type { Category, SocialPlatform, SwipeCard, Trip } from '@/models';
import type { ItemDraft } from '@/services/itineraryService';
import type { PlaceSuggestion } from './places';

import { checkFetchUrl, platformOf } from '../../supabase/functions/_shared/importCore';
import { AIRPORTS } from '@/data/airports';

import { addDays, isIsoDay } from './dates';
import { toUtcMin } from './flightSearch';
import { haversineKm } from './geo';

/**
 * AI import, app side. The server's AI answer is treated as untrusted input: every field is checked
 * here, item by item, and nothing reaches the deck or the plan until the user ticks it.
 */

/* ───────────────────────────── Links ───────────────────────────── */

export type ImportUrl = { ok: true; url: string; platform: SocialPlatform } | { ok: false; error: string };

/** Any public https link; TikTok, Instagram and YouTube are recognised by host. */
export function parseImportUrl(input: string): ImportUrl {
  const raw = input.trim();
  if (!raw) return { ok: false, error: 'Paste a link.' };
  const checked = checkFetchUrl(raw);
  if (!checked.ok) return checked;
  return { ok: true, url: checked.url.toString(), platform: platformOf(checked.url) };
}

/* ───────────────────────────── Places ───────────────────────────── */

const CATEGORIES: Category[] = ['food', 'sight', 'activity', 'nightlife', 'nature', 'shopping', 'other'];
const MAX_PLACES = 5;

export interface PlaceCandidate {
  name: string;
  area: string | null;
  city: string | null;
  country: string | null;
  category: Category;
  evidence: string;
  confidence: 'high' | 'medium';
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const text = (v: unknown, max = 120): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim();
  return t && t.length <= max ? t : null;
};
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function normalizePlaceResult(json: unknown): PlaceCandidate[] {
  const list = obj(json)?.places;
  if (!Array.isArray(list)) return [];
  const out: PlaceCandidate[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    const p = obj(raw);
    if (!p) continue;
    const name = text(p.name, 80);
    if (!name || name.length < 2) continue;
    if (p.confidence !== 'high' && p.confidence !== 'medium') continue;
    const city = text(p.city);
    const id = `${key(name)}|${key(city ?? '')}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      name,
      area: text(p.area),
      city,
      country: text(p.country),
      category: CATEGORIES.includes(p.category as Category) ? (p.category as Category) : 'other',
      evidence: text(p.evidence, 200) ?? '',
      confidence: p.confidence,
    });
    if (out.length === MAX_PLACES) break;
  }
  return out;
}

export function searchQueryFor(c: PlaceCandidate): string {
  const where = c.city ?? c.country;
  return where ? `${c.name}, ${where}` : c.name;
}

export const FAR_KM = 150;

/** A gentle flag when a found place is far from the trip; null when close or the trip has no map point. */
export function distanceWarning(place: { lat: number; lng: number }, trip: Trip): string | null {
  if (!trip.place) return null;
  const km = haversineKm(place, trip.place);
  if (km <= FAR_KM) return null;
  return `About ${Math.round(km / 10) * 10} km from ${trip.destination}`;
}

/** Whether this link, or a card with this place's name, is already in the deck. */
export function dedupeAgainstDeck(cards: SwipeCard[], url: string, name: string): 'link' | 'place' | null {
  if (cards.some((c) => c.source.url === url)) return 'link';
  if (cards.some((c) => key(c.title) === key(name))) return 'place';
  return null;
}

/* ───────────────────────────── Reservations ───────────────────────────── */

export function normalizeTime(s: string | null | undefined): string | null {
  if (typeof s !== 'string') return null;
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*([ap])?\.?\s*m?\.?\s*$/i.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ap = m[3]?.toLowerCase();
  if (min > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (ap === 'p' ? 12 : 0);
  } else if (h > 23) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function normalizeDate(s: string | null | undefined): string | null {
  return isIsoDay(s) ? (s as string) : null;
}

export interface FlightFound {
  airline: string | null;
  number: string | null;
  fromCode: string | null;
  fromCity: string | null;
  toCode: string | null;
  toCity: string | null;
  departDate: string | null;
  departTime: string | null;
  arriveDate: string | null;
  arriveTime: string | null;
  confirmation: string | null;
}

export interface StayFound {
  name: string;
  address: string | null;
  city: string | null;
  checkInDate: string | null;
  checkInTime: string | null;
  checkOutDate: string | null;
  checkOutTime: string | null;
  confirmation: string | null;
}

const code = (v: unknown) => {
  const t = text(v, 3)?.toUpperCase();
  return t && /^[A-Z]{3}$/.test(t) ? t : null;
};

export function normalizeBookingResult(json: unknown): { flights: FlightFound[]; stays: StayFound[] } {
  const o = obj(json);
  const flights: FlightFound[] = [];
  const stays: StayFound[] = [];
  for (const raw of Array.isArray(o?.flights) ? o.flights : []) {
    const f = obj(raw);
    if (!f) continue;
    const row: FlightFound = {
      airline: text(f.airline, 60),
      number: text(f.number, 20),
      fromCode: code(f.fromCode),
      fromCity: text(f.fromCity, 60),
      toCode: code(f.toCode),
      toCity: text(f.toCity, 60),
      departDate: normalizeDate(f.departDate as string),
      departTime: normalizeTime(f.departTime as string),
      arriveDate: normalizeDate(f.arriveDate as string),
      arriveTime: normalizeTime(f.arriveTime as string),
      confirmation: text(f.confirmation, 40),
    };
    // A leg needs at least a flight number or a place at each end to mean anything.
    if (!row.number && !((row.fromCode || row.fromCity) && (row.toCode || row.toCity))) continue;
    flights.push(row);
  }
  for (const raw of Array.isArray(o?.stays) ? o.stays : []) {
    const s = obj(raw);
    const name = text(s?.name, 80);
    if (!s || !name) continue;
    stays.push({
      name,
      address: text(s.address, 200),
      city: text(s.city, 60),
      checkInDate: normalizeDate(s.checkInDate as string),
      checkInTime: normalizeTime(s.checkInTime as string),
      checkOutDate: normalizeDate(s.checkOutDate as string),
      checkOutTime: normalizeTime(s.checkOutTime as string),
      confirmation: text(s.confirmation, 40),
    });
  }
  return { flights, stays };
}

export interface BookingRow {
  draft: ItemDraft;
  label: string;
  warning: string | null;
  /** False when the plan can't hold it (outside the trip's dates). */
  addable: boolean;
}

export const OUTSIDE_TRIP = 'Outside this trip’s dates';
export const NO_DATE = 'No date found — added as an idea to schedule';
const DEFAULT_FLIGHT_MIN = 120;

const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

const tzOf = (code: string | null) => (code ? AIRPORTS.find((a) => a.code === code)?.tz : undefined);

/**
 * Times on a confirmation are local to each airport, so the length is only worked out when both
 * airports' time zones are known (standard time); otherwise it is 2 h, shown as an estimate.
 */
function flightMinutes(f: FlightFound): number {
  const fromTz = tzOf(f.fromCode);
  const toTz = tzOf(f.toCode);
  if (!f.departDate || !f.departTime || !f.arriveDate || !f.arriveTime || fromTz == null || toTz == null) return DEFAULT_FLIGHT_MIN;
  const m = toUtcMin(f.arriveDate, f.arriveTime, toTz) - toUtcMin(f.departDate, f.departTime, fromTz);
  return m >= 20 && m <= 36 * 60 ? m : DEFAULT_FLIGHT_MIN;
}

const inWindow = (day: string, trip: Pick<Trip, 'startDate' | 'endDate'>) => day >= addDays(trip.startDate, -1) && day <= addDays(trip.endDate, 1);

/** Plan items for what was found, in the order of the confirmation. */
export function bookingDrafts(found: { flights: FlightFound[]; stays: StayFound[] }, trip: Trip): BookingRow[] {
  const rows: BookingRow[] = [];
  for (const f of found.flights) {
    const from = f.fromCode ?? f.fromCity ?? '?';
    const to = f.toCode ?? f.toCity ?? '?';
    const dated = f.departDate != null;
    const within = dated && inWindow(f.departDate!, trip);
    rows.push({
      label: `${[f.airline, f.number].filter(Boolean).join(' ') || 'Flight'} · ${from} → ${to}`,
      warning: !dated ? NO_DATE : within ? null : OUTSIDE_TRIP,
      addable: !dated || within,
      draft: {
        title: `Flight to ${f.toCity ?? f.toCode ?? 'destination'}`,
        emoji: '✈️',
        kind: 'transport',
        status: 'proposed',
        day: dated ? f.departDate : null,
        startTime: dated ? (f.departTime ?? '12:00') : null,
        durationMin: flightMinutes(f),
        location: f.fromCity || f.fromCode ? { name: [f.fromCity, f.fromCode && `(${f.fromCode})`].filter(Boolean).join(' ') } : null,
        tags: ['flight', 'imported'],
        notes: 'Imported from a confirmation.',
        details: {
          ...(f.confirmation ? { confirmationCode: f.confirmation } : {}),
          ...(f.airline ? { provider: f.airline } : {}),
          flight: {
            airline: f.airline ?? '',
            number: f.number ?? '',
            fromCode: f.fromCode,
            fromCity: f.fromCity ?? f.fromCode ?? '',
            toCode: f.toCode,
            toCity: f.toCity ?? f.toCode ?? '',
            arriveDay: f.arriveDate ?? f.departDate ?? '',
            arriveTime: f.arriveTime ?? '',
            stops: 0,
            via: [],
            fare: '',
            cabin: '',
            passengers: 0,
          },
        },
      },
    });
  }
  for (const s of found.stays) {
    const dated = s.checkInDate != null && s.checkOutDate != null && s.checkOutDate > s.checkInDate;
    const within = dated && inWindow(s.checkInDate!, trip) && s.checkOutDate! <= addDays(trip.endDate, 1);
    rows.push({
      label: `${s.name}${dated ? ` · ${dayGap(s.checkInDate!, s.checkOutDate!)} nights` : ''}`,
      warning: !dated ? NO_DATE : within ? null : OUTSIDE_TRIP,
      addable: !dated || within,
      draft: {
        title: s.name,
        emoji: '🏨',
        kind: 'lodging',
        status: 'proposed',
        day: dated ? s.checkInDate : null,
        endDay: dated ? s.checkOutDate : null,
        startTime: dated ? s.checkInTime : null,
        durationMin: 60,
        location: { name: s.address ?? s.name },
        tags: ['imported'],
        notes: 'Imported from a confirmation.',
        details: {
          ...(s.confirmation ? { confirmationCode: s.confirmation } : {}),
          ...(s.address ? { address: s.address } : {}),
          ...(s.checkInTime ? { checkInTime: s.checkInTime } : {}),
          ...(s.checkOutTime ? { checkOutTime: s.checkOutTime } : {}),
        },
      },
    });
  }
  return rows;
}

/* ───────────────────────────── Finding a spot on the map ───────────────────────────── */

/** OSM keys that name a single place someone would go to, best first. Roads, stops and borders are left out. */
const SPOT_RANK: Record<string, number> = { amenity: 3, tourism: 3, historic: 3, shop: 3, leisure: 2, craft: 2, natural: 2, building: 1, landuse: 1, man_made: 1 };

interface PhotonSpot {
  geometry?: { coordinates?: number[] };
  properties?: { name?: string; osm_key?: string; osm_value?: string; osm_type?: string; osm_id?: number; country?: string; city?: string; district?: string; locality?: string; state?: string };
}

/** Photon results as single spots (a ramen shop, a shrine, a beach), venues first. */
export function parsePhotonSpots(json: unknown): PlaceSuggestion[] {
  const features = (obj(json)?.features ?? []) as PhotonSpot[];
  if (!Array.isArray(features)) return [];
  const ranked: { p: PlaceSuggestion; rank: number; i: number }[] = [];
  features.forEach((f, i) => {
    const p = f?.properties ?? {};
    const c = f?.geometry?.coordinates;
    const rank = SPOT_RANK[p.osm_key ?? ''];
    if (!p.name || !rank || !c || c.length < 2) return;
    const where = [p.district ?? p.locality, p.city ?? p.state, p.country].filter((x, n, all) => x && all.indexOf(x) === n);
    ranked.push({
      i,
      rank,
      p: {
        id: `${p.osm_type ?? 'x'}${p.osm_id ?? i}`,
        name: p.name,
        subtitle: where.join(' · '),
        country: p.country ?? null,
        kind: p.osm_key === 'natural' || p.osm_key === 'leisure' ? 'park' : 'landmark',
        lat: c[1],
        lng: c[0],
        imageUrl: null,
        wikiTitle: null,
        source: 'online',
      },
    });
  });
  return ranked.sort((a, b) => b.rank - a.rank || a.i - b.i).map((x) => x.p);
}
