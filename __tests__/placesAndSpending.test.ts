import { attachWikiImages, attractionsFromPages, bundledKeyFor, classifyAttraction, famousFirst, kindFromOsm, localIdeas, parsePhoton, isPlacePhoto, PlaceSuggestion, rankPlaces, searchOffline } from '../src/logic/places';
import { POPULAR_PLACES } from '../src/data/places';
import { byCategory, byDay, categorize, groupByDay, summarize } from '../src/logic/spending';
import { expense } from './factories';

const photon = {
  features: [
    { geometry: { coordinates: [135.768, 35.0116] }, properties: { osm_id: 1, osm_type: 'R', osm_key: 'place', osm_value: 'city', name: 'Kyoto', country: 'Japan', state: 'Kyoto Prefecture' } },
    { geometry: { coordinates: [135.45, 35.24] }, properties: { osm_id: 2, osm_type: 'R', osm_key: 'place', osm_value: 'province', name: 'Kyoto Prefecture', country: 'Japan' } },
    { geometry: { coordinates: [135.7, 35.0] }, properties: { osm_id: 3, osm_type: 'W', osm_key: 'highway', osm_value: 'residential', name: 'Kyoto Street', country: 'Japan' } },
    { geometry: { coordinates: [135.768, 35.0116] }, properties: { osm_id: 4, osm_type: 'N', osm_key: 'place', osm_value: 'city', name: 'Kyoto', country: 'Japan', state: 'Kyoto Prefecture' } },
    { geometry: { coordinates: [-119.51, 37.85] }, properties: { osm_id: 5, osm_type: 'R', osm_key: 'leisure', osm_value: 'nature_reserve', name: 'Yosemite National Park', country: 'United States', state: 'California' } },
  ],
};

describe('destination search', () => {
  test('Photon results become clean suggestions (no streets, no duplicates)', () => {
    const s = parsePhoton(photon);
    expect(s.map((x) => `${x.name}:${x.kind}`)).toEqual(['Kyoto:city', 'Kyoto Prefecture:region', 'Yosemite National Park:park']);
    expect(s[0].subtitle).toBe('Kyoto Prefecture · Japan');
    expect(kindFromOsm('place', 'neighbourhood')).toBeNull();
    expect(kindFromOsm('boundary', 'national_park')).toBe('park');
  });
  test('a Wikipedia photo is only used when the article is really about this place', () => {
    const [kyoto, , yosemite] = parsePhoton(photon);
    const out = attachWikiImages(
      [kyoto, yosemite],
      [
        { title: 'Kyoto', thumbnail: { source: 'https://img/kyoto.jpg' }, coordinates: [{ lat: 35.01, lon: 135.77 }] },
        { title: 'Yosemite National Park', thumbnail: { source: 'https://img/far.jpg' }, coordinates: [{ lat: 10, lon: 10 }] },
      ],
    );
    expect(out[0].imageUrl).toBe('https://img/kyoto.jpg');
    expect(out[1].imageUrl).toBeNull();
  });
  test('offline fallback searches the bundled list (accent-insensitive)', () => {
    expect(searchOffline('reykja', POPULAR_PLACES)[0].name).toBe('Reykjavík');
    expect(searchOffline('cancun', POPULAR_PLACES)[0].name).toBe('Cancún');
    expect(searchOffline('york', POPULAR_PLACES)[0].name).toBe('New York City');
    expect(searchOffline('', POPULAR_PLACES)).toEqual([]);
    expect(POPULAR_PLACES.length).toBeGreaterThanOrEqual(90);
  });
  test('ranking puts the famous city above small towns with the same prefix', () => {
    const p = (name: string, country: string, kind: 'town' | 'city'): PlaceSuggestion => ({ id: name, name, subtitle: country, country, kind, lat: 0, lng: 0, imageUrl: null, wikiTitle: null, source: 'online' });
    const online = [p('Barceo', 'Spain', 'town'), p('Barcelona', 'Spain', 'city'), p('Barcea', 'Romania', 'town')];
    expect(rankPlaces(online, 'barce', POPULAR_PLACES).map((x) => x.name)).toEqual(['Barcelona', 'Barceo', 'Barcea']);
    // A famous match missing from the online results is still offered, and nothing is duplicated.
    const ranked = rankPlaces([p('Barceo', 'Spain', 'town')], 'barce', POPULAR_PLACES);
    expect(ranked[0].name).toBe('Barcelona');
    expect(ranked.filter((x) => x.name === 'Barcelona')).toHaveLength(1);
  });
  test('locator maps, emblems and logos are not used as place photos', () => {
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Barceo_locator_map.svg/320px-Barceo.svg.png')).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Escudo_de_Barceo.png')).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Barcelona_skyline.jpg')).toBe(true);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Flag_of_Spain.svg.png')).toBe(false); // a flag is never a place photo
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Flag_of_Catalonia.svg.png')).toBe(false);
  });
  test('bundled destinations keep their curated decks', () => {
    expect(bundledKeyFor('Kyoto', 'Japan')).toBe('kyoto');
    expect(bundledKeyFor('Positano', 'Italy')).toBe('amalfi');
    expect(bundledKeyFor('Paris', 'France')).toBe('other');
  });
});

describe('nearby attractions', () => {
  test('keeps visitable places, drops stations, battles and wards', () => {
    expect(classifyAttraction('Kinkaku-ji', 'Zen Buddhist temple in Kyoto, Japan')?.category).toBe('sight');
    expect(classifyAttraction('Nishiki Market', 'Marketplace in downtown Kyoto, Japan')?.category).toBe('food');
    expect(classifyAttraction('Arashiyama', 'District of Kyoto, Japan')?.category).toBe('sight');
    // The description wins over a misleading title.
    expect(classifyAttraction("Trajan's Market", 'Ancient Roman ruins in Rome')?.category).toBe('sight');
    expect(classifyAttraction('Karasuma Station', 'Railway station in Kyoto, Japan')).toBeNull();
    expect(classifyAttraction('Battle of Toba–Fushimi', '1868 battle of the Boshin War')).toBeNull();
    expect(classifyAttraction('Sakyō-ku, Kyoto', 'Ward of Kyoto in Japan')).toBeNull();
  });
  test('ranks by relevance, de-duplicates, stays within range, varies categories', () => {
    const center = { lat: 35.0116, lng: 135.7681 };
    const pages = [
      { title: 'Kyoto', description: 'City in Japan', coordinates: [{ lat: 35.01, lon: 135.76 }], index: 1 },
      { title: 'Heian Shrine', description: 'Shinto shrine in Kyoto', thumbnail: { source: 'x' }, coordinates: [{ lat: 35.016, lon: 135.782 }], index: 2 },
      { title: 'Far Temple', description: 'Buddhist temple', coordinates: [{ lat: 36.5, lon: 137 }], index: 3 },
      { title: 'Nishiki Market', description: 'Marketplace in Kyoto', coordinates: [{ lat: 35.005, lon: 135.765 }], index: 4 },
      { title: 'Heian Shrine', description: 'Shinto shrine in Kyoto', coordinates: [{ lat: 35.016, lon: 135.782 }], index: 5 },
    ];
    const a = attractionsFromPages(pages, center, 'Kyoto');
    expect(a.map((x) => x.title)).toEqual(['Heian Shrine', 'Nishiki Market']);
    expect(a[0].imageUrl).toBe('x');
    expect(a[0].location.lat).toBeCloseTo(35.016);
  });
  test('local ideas are tailored to the destination', () => {
    expect(localIdeas('Paris, France')[0].title).toBe('Street-food crawl in Paris');
  });
});

describe('spending analytics', () => {
  const es = [
    expense('a', 12_000, 'me', ['me', 'b'], { emoji: '🏨', description: 'Hotel', day: '2026-04-20' }),
    expense('b', 3_000, 'b', ['me', 'b', 'c'], { emoji: '🍜', description: 'Ramen', day: '2026-04-21' }),
    expense('c', 900, 'c', ['me', 'c'], { emoji: '💸', description: 'Taxi to the station', day: '2026-04-21', spendCategory: 'transport' }),
  ];
  test('categorises by explicit category, then emoji, then words', () => {
    expect(es.map(categorize)).toEqual(['stay', 'food', 'transport']);
    expect(categorize({ emoji: '💸', description: 'Museum tickets' })).toBe('activities');
  });
  test('category totals for the group and for me', () => {
    expect(byCategory(es).map((c) => [c.category, c.cents])).toEqual([
      ['food', 3_000],
      ['stay', 12_000],
      ['transport', 900],
    ]);
    const mine = byCategory(es, 'me');
    expect(mine.reduce((s, c) => s + c.cents, 0)).toBe(6_000 + 1_000 + 450);
    expect(mine.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
  });
  test('per-day spend and summary', () => {
    expect(byDay(es, 'me', ['2026-04-20', '2026-04-21', '2026-04-22'])).toEqual([
      { day: '2026-04-20', cents: 6_000 },
      { day: '2026-04-21', cents: 1_450 },
      { day: '2026-04-22', cents: 0 },
    ]);
    const s = summarize(es, [], ['me', 'b', 'c'], 'me');
    expect(s).toEqual({ groupTotal: 15_900, myShare: 7_450, iPaid: 12_000, net: 12_000 - 7_450 });
    expect(groupByDay(es).map((g) => g.day)).toEqual(['2026-04-21', '2026-04-20']);
  });
});

test('famous places come before merely relevant ones, without repeats', () => {
  const page = (title: string, index: number) => ({ title, index });
  expect(famousFirst([page('Eiffel Tower', 2), page('Louvre', 1)], [page('Small square', 1), page('Louvre', 2)]).map((p) => p.title)).toEqual(['Louvre', 'Eiffel Tower', 'Small square']);
});

test('stadiums, administrative districts and lost buildings are not things to visit', () => {
  expect(classifyAttraction('Tuileries Palace', 'Royal and imperial palace in Paris (1564–1883)')).toBeNull();
  expect(classifyAttraction('Palace of Versailles', 'Former royal residence in Versailles, France')).not.toBeNull();
  expect(classifyAttraction('Stade de France', 'Stadium in Saint-Denis, Paris, France')).toBeNull();
  expect(classifyAttraction('Lisbon District', 'District of Portugal')).toBeNull();
  expect(classifyAttraction('Belém, Lisbon', 'District of Lisbon, Portugal')?.category).toBe('sight');
  expect(classifyAttraction('Eiffel Tower', 'Tower in Paris, France')?.category).toBe('sight');
});
