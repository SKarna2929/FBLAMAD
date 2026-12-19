import type { PlaceSuggestion } from '@/logic/places';
import { importBooking, importedPlaceCard, importLink, type ImportDeps } from '@/services/importService';

import { card, trip } from './factories';

/* eslint-disable @typescript-eslint/no-require-imports */
// jest.mock calls are hoisted above the imports, and their factories can't use `import`.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
/* eslint-enable @typescript-eslint/no-require-imports */

const kyoto = trip({ destination: 'Kyoto', place: { name: 'Kyoto', subtitle: 'Japan', country: 'Japan', lat: 35.0116, lng: 135.7681, imageUrl: null } });
const sugg = (over: Partial<PlaceSuggestion>): PlaceSuggestion => ({
  id: 'p', name: 'Menbakaichidai', subtitle: 'Kamigyo · Kyoto', country: 'Japan', kind: 'poi', lat: 35.02, lng: 135.75,
  imageUrl: 'https://img.example.com/ramen.jpg', wikiTitle: null, source: 'online', ...over,
} as PlaceSuggestion);
const aiPlace = { name: 'Menbakaichidai', area: 'Kamigyo', city: 'Kyoto', country: 'Japan', category: 'food', evidence: 'Caption names it', confidence: 'high' };
const LINK = 'https://www.tiktok.com/@a/video/1234567';

function deps(result: unknown, results: PlaceSuggestion[] = []): ImportDeps & { bodies: unknown[]; queries: string[] } {
  const bodies: unknown[] = [];
  const queries: string[] = [];
  return {
    bodies,
    queries,
    invoke: async (body) => {
      bodies.push(body);
      if (result instanceof Error) throw result;
      return result;
    },
    search: async (q) => {
      queries.push(q);
      return results;
    },
  };
}

describe('importLink', () => {
  test('sends the link and destination, and locates each place, preferring the matching country', async () => {
    const d = deps({ places: [aiPlace], material: { title: 'Fire ramen!!', image: null, platform: 'tiktok' } }, [
      sugg({ id: 'us', country: 'United States', lat: 40, lng: -74 }),
      sugg({ id: 'jp' }),
    ]);
    const out = await importLink(kyoto, LINK, [], d);
    expect(d.bodies[0]).toEqual({ kind: 'link', url: LINK, destination: 'Kyoto' });
    expect(d.queries).toEqual(['Menbakaichidai, Kyoto']);
    expect(out.found).toHaveLength(1);
    expect(out.found[0].place?.id).toBe('jp');
    expect(out.found[0].warning).toBeNull();
    expect(out.found[0].duplicate).toBeNull();
    expect(out.material).toEqual({ title: 'Fire ramen!!', image: null, platform: 'tiktok' });
  });

  test('no match on the map → place is null, the candidate is still offered', async () => {
    const out = await importLink(kyoto, LINK, [], deps({ places: [aiPlace] }, []));
    expect(out.found[0].place).toBeNull();
  });

  test('a far-away match is flagged and a deck duplicate is marked', async () => {
    const deck = [card('c1', { title: 'Menbakaichidai' })];
    const out = await importLink(kyoto, LINK, deck, deps({ places: [aiPlace] }, [sugg({ lat: 35.6762, lng: 139.6503 })]));
    expect(out.found[0].warning).toMatch(/km from Kyoto/);
    expect(out.found[0].duplicate).toBe('place');
  });

  test('a bad link never reaches the server', async () => {
    const d = deps({ places: [] });
    await expect(importLink(kyoto, 'http://x.com', [], d)).rejects.toThrow('Only secure (https) links can be imported.');
    expect(d.bodies).toHaveLength(0);
  });

  test('server messages, like the daily limit, pass through as they are', async () => {
    await expect(importLink(kyoto, LINK, [], deps(new Error('Daily import limit reached (30). Try again tomorrow.')))).rejects.toThrow(
      'Daily import limit reached (30). Try again tomorrow.',
    );
  });
});

describe('importBooking', () => {
  test('sends exactly one input with the trip dates and returns plan rows', async () => {
    const d = deps({
      flights: [{ airline: 'Skylark', number: 'SK 1', fromCode: 'SFO', fromCity: 'San Francisco', toCode: 'KIX', toCity: 'Osaka', departDate: '2026-04-20', departTime: '09:00', arriveDate: '2026-04-21', arriveTime: '13:00', confirmation: 'ABC' }],
      stays: [],
    });
    const rows = await importBooking(kyoto, { text: 'Your flight SK 1…' }, d);
    expect(d.bodies[0]).toEqual({ kind: 'booking', destination: 'Kyoto', startDate: '2026-04-20', endDate: '2026-04-25', text: 'Your flight SK 1…' });
    expect(rows).toHaveLength(1);
    expect(rows[0].addable).toBe(true);
  });
  test('nothing to send → a clear message', async () => {
    await expect(importBooking(kyoto, { text: '   ' }, deps({}))).rejects.toThrow('Paste a confirmation, or pick a screenshot or PDF.');
  });
});

describe('importedPlaceCard', () => {
  test('a located place becomes a deck card with its map point and photo', () => {
    const c = importedPlaceCard(kyoto, { candidate: { ...aiPlace, category: 'food', confidence: 'high' }, place: sugg({}), warning: null, duplicate: null }, LINK, 'tiktok', 'u1', 'id1', 5);
    expect(c).toMatchObject({
      id: 'id1', tripId: kyoto.id, title: 'Menbakaichidai', category: 'food', imageUrl: 'https://img.example.com/ramen.jpg',
      location: { name: 'Menbakaichidai', lat: 35.02, lng: 135.75 }, description: 'Caption names it',
      source: { kind: 'link', url: LINK, platform: 'tiktok', addedBy: 'u1' }, createdAt: 5,
    });
  });
  test('an unlocated place keeps its name and area, with no map point', () => {
    const c = importedPlaceCard(kyoto, { candidate: { ...aiPlace, category: 'food', confidence: 'high' }, place: null, warning: null, duplicate: null }, LINK, 'tiktok', 'u1', 'id1', 5);
    expect(c.location).toEqual({ name: 'Menbakaichidai, Kamigyo' });
    expect(c.imageUrl).toBeUndefined();
  });
});
