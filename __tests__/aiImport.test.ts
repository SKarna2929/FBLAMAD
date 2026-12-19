import {
  bookingDrafts,
  dedupeAgainstDeck,
  distanceWarning,
  normalizeBookingResult,
  normalizeDate,
  normalizePlaceResult,
  normalizeTime,
  parseImportUrl,
  parsePhotonSpots,
  searchQueryFor,
} from '@/logic/aiImport';
import { isFlight } from '@/logic/schedule';
import { validateItem } from '@/services/itineraryService';

import { card, trip } from './factories';

/* eslint-disable @typescript-eslint/no-require-imports */
// jest.mock calls are hoisted above the imports, and their factories can't use `import`.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
/* eslint-enable @typescript-eslint/no-require-imports */

const place = (over: Record<string, unknown> = {}) => ({
  name: 'Menbakaichidai',
  area: 'Kamigyo',
  city: 'Kyoto',
  country: 'Japan',
  category: 'food',
  evidence: 'Caption: “fire ramen at Menbakaichidai”',
  confidence: 'high',
  ...over,
});

describe('parseImportUrl', () => {
  test('accepts TikTok, Instagram, YouTube and any public https page', () => {
    expect(parseImportUrl('https://www.tiktok.com/@a/video/1234567')).toMatchObject({ ok: true, platform: 'tiktok' });
    expect(parseImportUrl('https://www.instagram.com/reel/Cabc123/')).toMatchObject({ ok: true, platform: 'instagram' });
    expect(parseImportUrl('https://youtu.be/abc123')).toMatchObject({ ok: true, platform: 'youtube' });
    expect(parseImportUrl(' https://someblog.com/kyoto-eats ')).toMatchObject({ ok: true, platform: 'web', url: 'https://someblog.com/kyoto-eats' });
  });
  test('refuses http, private hosts and non-links', () => {
    expect(parseImportUrl('http://x.com').ok).toBe(false);
    expect(parseImportUrl('https://localhost/a').ok).toBe(false);
    expect(parseImportUrl('https://192.168.0.2/').ok).toBe(false);
    expect(parseImportUrl('ramen').ok).toBe(false);
    expect(parseImportUrl('').ok).toBe(false);
  });
});

describe('normalizePlaceResult: the AI’s JSON is never trusted', () => {
  test('empty material yields no places', () => {
    expect(normalizePlaceResult({ places: [] })).toEqual([]);
    for (const bad of [{}, null, 'x', 42, { places: 'nope' }]) expect(normalizePlaceResult(bad)).toEqual([]);
  });
  test('keeps a well-formed place', () => {
    expect(normalizePlaceResult({ places: [place()] })).toEqual([place()]);
  });
  test('low confidence is dropped', () => {
    expect(normalizePlaceResult({ places: [place({ confidence: 'low' })] })).toEqual([]);
  });
  test('bad items are dropped one by one; extra fields ignored; unknown category becomes other', () => {
    const out = normalizePlaceResult({
      places: [place({ name: '' }), place({ name: 42 }), place({ name: 'x'.repeat(81) }), place({ name: 'Kinkaku-ji', category: 'temple', extra: 1, city: 7 }), 'junk'],
    });
    expect(out).toEqual([{ ...place({ name: 'Kinkaku-ji', category: 'other', city: null }) }]);
  });
  test('duplicates collapse and at most five are kept', () => {
    const many = Array.from({ length: 8 }, (_, i) => place({ name: `Spot ${i}` }));
    expect(normalizePlaceResult({ places: [place(), place({ name: ' menbakaichidai ' }), ...many] })).toHaveLength(5);
  });
});

describe('searchQueryFor and distanceWarning', () => {
  test('search uses name and city, else country', () => {
    expect(searchQueryFor(place() as never)).toBe('Menbakaichidai, Kyoto');
    expect(searchQueryFor(place({ city: null }) as never)).toBe('Menbakaichidai, Japan');
    expect(searchQueryFor(place({ city: null, country: null }) as never)).toBe('Menbakaichidai');
  });
  test('warns only when far from the trip', () => {
    const kyoto = trip({ destination: 'Kyoto', place: { name: 'Kyoto', subtitle: 'Japan', country: 'Japan', lat: 35.0116, lng: 135.7681, imageUrl: null } });
    expect(distanceWarning({ lat: 34.6937, lng: 135.5023 }, kyoto)).toBeNull(); // Osaka, ~43 km
    expect(distanceWarning({ lat: 35.6762, lng: 139.6503 }, kyoto)).toMatch(/^About 3\d0 km from Kyoto$/); // Tokyo
    expect(distanceWarning({ lat: 35.6762, lng: 139.6503 }, trip())).toBeNull(); // trip without coordinates
  });
});

describe('dedupeAgainstDeck', () => {
  const deck = [card('c1', { title: 'Menbakaichidai', source: { kind: 'link', url: 'https://www.tiktok.com/@a/video/1234567', platform: 'tiktok', addedBy: 'a' } })];
  test('same link already in deck → link', () => {
    expect(dedupeAgainstDeck(deck, 'https://www.tiktok.com/@a/video/1234567', 'Other place')).toBe('link');
  });
  test('same place name → place', () => {
    expect(dedupeAgainstDeck(deck, 'https://someblog.com/x', '  MENBAKAICHIDAI ')).toBe('place');
  });
  test('new → null', () => {
    expect(dedupeAgainstDeck(deck, 'https://someblog.com/x', 'Kinkaku-ji')).toBeNull();
  });
});

describe('normalizeTime / normalizeDate', () => {
  test.each([
    ['10:40 PM', '22:40'],
    ['10:40pm', '22:40'],
    ['12:05 AM', '00:05'],
    ['12:30 PM', '12:30'],
    ['22:40', '22:40'],
    ['7:05', '07:05'],
    ['10.40', '10:40'],
    ['noonish', null],
    ['25:00', null],
    [null, null],
  ])('%s → %s', (inp, out) => {
    expect(normalizeTime(inp)).toBe(out);
  });
  test('dates must be real YYYY-MM-DD days', () => {
    expect(normalizeDate('2027-06-12')).toBe('2027-06-12');
    expect(normalizeDate('2027-02-30')).toBeNull();
    expect(normalizeDate('June 12')).toBeNull();
    expect(normalizeDate(null)).toBeNull();
  });
});

const flight = (over: Record<string, unknown> = {}) => ({
  airline: 'Skylark', number: 'SK 214', fromCode: 'SFO', fromCity: 'San Francisco', toCode: 'HND', toCity: 'Tokyo',
  departDate: '2027-06-12', departTime: '11:05', arriveDate: '2027-06-13', arriveTime: '15:20', confirmation: 'K7Q2MX', ...over,
});
const stay = (over: Record<string, unknown> = {}) => ({
  name: 'Hotel Kanade', address: '1-2-3 Asakusa, Taito', city: 'Tokyo', checkInDate: '2027-06-12', checkInTime: '3:00 PM',
  checkOutDate: '2027-06-16', checkOutTime: '11:00 AM', confirmation: 'HK-88', ...over,
});

describe('normalizeBookingResult', () => {
  test('malformed input gives empty lists', () => {
    for (const bad of [null, {}, 'x', { flights: 'no', stays: 3 }]) expect(normalizeBookingResult(bad)).toEqual({ flights: [], stays: [] });
  });
  test('cleans fields, normalizes dates and times, drops entries with nothing usable', () => {
    const out = normalizeBookingResult({
      flights: [flight({ departTime: '11:05 AM', arriveTime: '3:20 PM', fromCode: 'sfo', extra: true }), flight({ airline: null, number: null, fromCode: null, toCode: null, fromCity: null, toCity: null }), 'junk'],
      stays: [stay(), stay({ name: null })],
    });
    expect(out.flights).toHaveLength(1);
    expect(out.flights[0]).toMatchObject({ departTime: '11:05', arriveTime: '15:20', fromCode: 'SFO' });
    expect(out.stays).toHaveLength(1);
    expect(out.stays[0]).toMatchObject({ checkInTime: '15:00', checkOutTime: '11:00' });
  });
});

describe('bookingDrafts', () => {
  const tokyo = trip({ destination: 'Tokyo', startDate: '2027-06-12', endDate: '2027-06-18' });

  test('a round trip becomes one plan item per leg, each on its own day, and each passes the plan’s own checks', () => {
    const found = normalizeBookingResult({
      flights: [flight(), flight({ number: 'SK 215', fromCode: 'HND', fromCity: 'Tokyo', toCode: 'SFO', toCity: 'San Francisco', departDate: '2027-06-18', departTime: '17:00', arriveDate: '2027-06-18', arriveTime: '10:45' })],
      stays: [],
    });
    const rows = bookingDrafts(found, tokyo);
    expect(rows.map((r) => r.draft.day)).toEqual(['2027-06-12', '2027-06-18']);
    for (const r of rows) {
      expect(r.addable).toBe(true);
      expect(isFlight(r.draft)).toBe(true);
      expect(r.draft.tags).toEqual(expect.arrayContaining(['flight', 'imported']));
      expect(validateItem(tokyo, r.draft, [])).toBeNull();
    }
    expect(rows[0].draft.details?.flight).toMatchObject({ fromCode: 'SFO', toCode: 'HND', arriveDay: '2027-06-13', arriveTime: '15:20' });
    expect(rows[0].draft.details?.confirmationCode).toBe('K7Q2MX');
    expect(rows[0].draft.durationMin).toBe(675); // SFO 11:05 (UTC−8) → HND 15:20 next day (UTC+9): 11 h 15 min
    expect(rows[1].draft.durationMin).toBe(645); // HND 17:00 → SFO 10:45, same day: 10 h 45 min
  });

  test('flight length: unknown airports fall back to 2 h rather than subtracting clock times across zones', () => {
    const [row] = bookingDrafts(normalizeBookingResult({ flights: [flight({ fromCode: null, toCode: null, arriveDate: '2027-06-13' })], stays: [] }), tokyo);
    expect(row.draft.durationMin).toBe(120);
  });

  test('a stay becomes lodging from check-in to check-out', () => {
    const [row] = bookingDrafts(normalizeBookingResult({ flights: [], stays: [stay()] }), tokyo);
    expect(row.draft).toMatchObject({ kind: 'lodging', day: '2027-06-12', endDay: '2027-06-16', startTime: '15:00', title: 'Hotel Kanade' });
    expect(row.draft.details).toMatchObject({ checkInTime: '15:00', checkOutTime: '11:00', address: '1-2-3 Asakusa, Taito', confirmationCode: 'HK-88' });
    expect(validateItem(tokyo, row.draft, [])).toBeNull();
  });

  test('outside the trip’s dates → shown, but not addable', () => {
    const [row] = bookingDrafts(normalizeBookingResult({ flights: [flight({ departDate: '2027-08-01', arriveDate: '2027-08-01' })], stays: [] }), tokyo);
    expect(row.addable).toBe(false);
    expect(row.warning).toBe('Outside this trip’s dates');
  });

  test('no date found → added as an unscheduled idea', () => {
    const [f, s] = bookingDrafts(
      normalizeBookingResult({ flights: [flight({ departDate: null, arriveDate: null })], stays: [stay({ checkOutDate: null })] }),
      tokyo,
    );
    for (const row of [f, s]) {
      expect(row.addable).toBe(true);
      expect(row.draft.day).toBeNull();
      expect(row.draft.status).toBe('proposed');
      expect(row.warning).toBe('No date found — added as an idea to schedule');
      expect(validateItem(tokyo, row.draft, [])).toBeNull();
    }
  });
});

describe('parsePhotonSpots: single places, not just cities', () => {
  const feat = (name: string, osm_key: string, osm_value: string, lng = 135.77, lat = 34.97, extra: Record<string, unknown> = {}) => ({
    geometry: { coordinates: [lng, lat] },
    properties: { name, osm_key, osm_value, osm_type: 'N', osm_id: name.length, country: 'Japan', city: 'Kyoto', district: 'Fushimi', ...extra },
  });
  test('keeps shops, sights, venues and parks; drops roads, stations and boundaries; puts venues first', () => {
    const out = parsePhotonSpots({
      features: [
        feat('Fushimi Inari-taisha', 'landuse', 'religious'),
        feat('Inari Taisha-mae', 'highway', 'bus_stop'),
        feat('Fushimi Inari Taisha', 'amenity', 'place_of_worship'),
        feat('Inari Station', 'railway', 'station'),
        feat('Fushimi Ward', 'boundary', 'administrative'),
        feat('Menbakaichidai', 'amenity', 'restaurant'),
      ],
    });
    expect(out.map((p) => p.name)).toEqual(['Fushimi Inari Taisha', 'Menbakaichidai', 'Fushimi Inari-taisha']);
    expect(out[0]).toMatchObject({ kind: 'landmark', country: 'Japan', subtitle: 'Fushimi · Kyoto · Japan', lat: 34.97, lng: 135.77 });
  });
  test('copes with junk', () => {
    expect(parsePhotonSpots(null)).toEqual([]);
    expect(parsePhotonSpots({ features: [{ properties: { name: 'x' } }] })).toEqual([]);
  });
});
