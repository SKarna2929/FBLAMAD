import type { Category, CostModel, DestinationKey, Place } from '@/models';
import { haversineKm } from './geo';

/**
 * Destination search + "real places near you" — the PURE half (parsing, filtering, ranking,
 * classifying). The network half lives in services/placeService.ts.
 *
 *   Search  : Photon (OpenStreetMap) autocomplete → every city, region, island, country, park
 *   Photos  : Wikipedia page images, accepted only when the article's coordinates match the place
 *   Nearby  : Wikipedia "nearcoord" search → famous sights near the destination, classified into
 *             deck categories with rough cost/duration estimates
 */

export type PlaceKind = 'country' | 'region' | 'city' | 'town' | 'island' | 'park' | 'landmark' | 'area';

export interface PlaceSuggestion {
  id: string;
  name: string;
  /** "Kansai · Japan" */
  subtitle: string;
  country: string | null;
  kind: PlaceKind;
  lat: number;
  lng: number;
  imageUrl: string | null;
  wikiTitle: string | null;
  source: 'online' | 'offline';
}

export const KIND_LABEL: Record<PlaceKind, string> = {
  country: 'Country',
  region: 'Region',
  city: 'City',
  town: 'Town',
  island: 'Island',
  park: 'Nature',
  landmark: 'Landmark',
  area: 'Area',
};

/** The icon shown for a place with no real photo (Ionicons names; never a picture of somewhere else). */
export const KIND_ICON = {
  country: 'flag-outline',
  region: 'compass-outline',
  city: 'business-outline',
  town: 'home-outline',
  island: 'sunny-outline',
  park: 'leaf-outline',
  landmark: 'location-outline',
  area: 'location-outline',
} as const satisfies Record<PlaceKind, string>;

/* ───────────────────────────── Photon ───────────────────────────── */

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    type?: string;
    name?: string;
    country?: string;
    state?: string;
    county?: string;
    city?: string;
  };
}

const PLACE_VALUES: Record<string, PlaceKind> = {
  country: 'country',
  state: 'region',
  province: 'region',
  region: 'region',
  county: 'region',
  archipelago: 'island',
  island: 'island',
  islet: 'island',
  city: 'city',
  town: 'town',
  village: 'town',
  municipality: 'town',
};

const NATURE_VALUES = new Set(['national_park', 'nature_reserve', 'protected_area', 'park', 'beach', 'valley', 'peak', 'volcano', 'bay', 'lake', 'glacier', 'canyon', 'cape', 'waterfall', 'mountain_range']);
const LANDMARK_VALUES = new Set(['attraction', 'museum', 'castle', 'monument', 'viewpoint', 'theme_park', 'zoo', 'ruins', 'archaeological_site', 'palace', 'cathedral']);

export function kindFromOsm(key: string | undefined, value: string | undefined): PlaceKind | null {
  if (!key || !value) return null;
  if (key === 'place') return PLACE_VALUES[value] ?? null;
  if (key === 'boundary' && (value === 'national_park' || value === 'protected_area')) return 'park';
  if ((key === 'leisure' || key === 'natural' || key === 'boundary') && NATURE_VALUES.has(value)) return 'park';
  if ((key === 'tourism' || key === 'historic') && LANDMARK_VALUES.has(value)) return 'landmark';
  return null;
}

/** Photon GeoJSON → clean, de-duplicated suggestions (no streets, shops or neighbourhoods). */
export function parsePhoton(json: unknown): PlaceSuggestion[] {
  const features = ((json as { features?: PhotonFeature[] })?.features ?? []) as PhotonFeature[];
  const out: PlaceSuggestion[] = [];
  const seen = new Set<string>();
  for (const f of features) {
    const p = f.properties ?? {};
    const c = f.geometry?.coordinates;
    if (!p.name || !c || c.length < 2) continue;
    const kind = kindFromOsm(p.osm_key, p.osm_value);
    if (!kind) continue;
    const key = `${p.name.toLowerCase()}|${(p.country ?? '').toLowerCase()}|${kind === 'country' ? '' : (p.state ?? '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const parts = kind === 'country' ? [] : [p.state && p.state !== p.name ? p.state : null, p.country].filter(Boolean);
    out.push({
      id: `${p.osm_type ?? 'x'}${p.osm_id ?? out.length}`,
      name: p.name,
      subtitle: parts.join(' · ') || KIND_LABEL[kind],
      country: p.country ?? (kind === 'country' ? p.name : null),
      kind,
      lat: c[1],
      lng: c[0],
      imageUrl: null,
      wikiTitle: null,
      source: 'online',
    });
  }
  return out;
}

/* ───────────────────────────── Wikipedia photos ───────────────────────────── */

export interface WikiPage {
  title: string;
  description?: string;
  thumbnail?: { source: string };
  coordinates?: { lat: number; lon: number }[];
  index?: number;
}

/** How far the article's pin may be from the place for its photo to count as "this place". */
const MAX_KM: Record<PlaceKind, number> = { country: Infinity, region: 400, island: 150, city: 60, town: 30, park: 120, landmark: 30, area: 40 };

/**
 * Wikipedia's lead image is sometimes a flag, locator map, coat of arms, logo or satellite view — not
 * a photo of the place. None of those are ever shown as a place's photo. PNG files on Wikipedia are
 * almost always maps and diagrams, so only photo formats count.
 */
const NOT_A_PHOTO = /(flag|locator|location[_ ]map|[_ ]map[._ ]|map_of|static_map|mapa|karte|carte|coat[_ ]of[_ ]arms|escudo|blason|wappen|herb[_ ]|seal[_ ]of|logo|emblem|satellite|from[_ ]space|[_ ]topo[._]|relief|comparison|\.svg|\.png)/i;

export function isPlacePhoto(url: string): boolean {
  let u = url;
  try {
    u = decodeURIComponent(url);
  } catch {
    // keep the raw URL
  }
  return !NOT_A_PHOTO.test(u);
}

/**
 * Attaches Wikipedia photos to suggestions. `pages` come from a titles= query; `redirects` maps
 * the requested title to the article title. A page only counts when its coordinates agree. A page
 * that is the place but has no real photo (a country's flag) still records `wikiTitle`, so the
 * "Tourism in …" article can supply one.
 */
export function attachWikiImages(
  suggestions: PlaceSuggestion[],
  pages: WikiPage[],
  redirects: { from: string; to: string }[] = [],
  normalized: { from: string; to: string }[] = [],
): PlaceSuggestion[] {
  const byTitle = new Map(pages.map((p) => [p.title, p]));
  const follow = (t: string) => {
    let x = normalized.find((n) => n.from === t)?.to ?? t;
    x = redirects.find((r) => r.from === x)?.to ?? x;
    return x;
  };
  return suggestions.map((s) => {
    const page = byTitle.get(follow(s.name));
    if (!page) return s;
    const geo = page.coordinates?.[0];
    if (geo && haversineKm({ lat: s.lat, lng: s.lng }, { lat: geo.lat, lng: geo.lon }) > MAX_KM[s.kind]) return s;
    if (!geo && s.kind !== 'country' && s.kind !== 'region') return s;
    const src = page.thumbnail?.source;
    return { ...s, imageUrl: src && isPlacePhoto(src) ? src : null, wikiTitle: page.title };
  });
}

/** The article whose lead photo stands in for a place with no photo of its own ("Tourism in Japan"). */
export function tourismTitle(article: string): string {
  return `Tourism in ${article}`;
}

/** Fills in a photo from the place's "Tourism in …" article, for places matched to an article with no real photo. */
export function attachTourismImages(suggestions: PlaceSuggestion[], pages: WikiPage[], redirects: { from: string; to: string }[] = [], normalized: { from: string; to: string }[] = []): PlaceSuggestion[] {
  const byTitle = new Map(pages.map((p) => [p.title, p]));
  // A redirect means there is no tourism article for this place itself ("Tourism in Bali" goes to
  // "Tourism in Indonesia"), and a photo from elsewhere in the country is not a photo of it.
  const redirected = new Set(redirects.map((r) => r.from));
  return suggestions.map((s) => {
    if (s.imageUrl || !s.wikiTitle) return s;
    const asked = tourismTitle(s.wikiTitle);
    const title = normalized.find((n) => n.from === asked)?.to ?? asked;
    if (redirected.has(title)) return s;
    const src = byTitle.get(title)?.thumbnail?.source;
    return src && isPlacePhoto(src) ? { ...s, imageUrl: src } : s;
  });
}

/* ───────────────────────────── Offline fallback ───────────────────────────── */

export function normalizeQuery(q: string): string {
  return q
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Prefix matches first, then word-prefix, then substring. */
export function searchOffline(query: string, list: [string, string, string, number, number, PlaceKind][], limit = 8): PlaceSuggestion[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const scored = list
    .map(([name, subtitle, country, lat, lng, kind]) => {
      const n = normalizeQuery(name);
      const c = normalizeQuery(country);
      const score = n.startsWith(q) ? 3 : n.split(/[\s,—-]+/).some((w) => w.startsWith(q)) ? 2 : n.includes(q) || c.startsWith(q) ? 1 : 0;
      return { score, s: { id: `off-${name}`, name, subtitle, country, kind, lat, lng, imageUrl: null, wikiTitle: null, source: 'offline' as const } };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name));
  return scored.slice(0, limit).map((x) => x.s);
}

/* ───────────────────────────── Nearby attractions ───────────────────────────── */

const BAD = /\b(station|railway|metro|line|rebellion|battle|siege|famine|incident|diocese|department|timeline|school|university|college|hospital|company|election|earthquake|ward|airport|clan|era|period|event|massacre|disaster|politician|footballer|album|film|novel|municipality|prefecture|county|province|village|town in|city in|capital|constituency|parish|neighbourhood in|road|highway|street car|bus|stadium|arena|sports venue)\b/i;

/** No longer standing: "demolished", or a finished span of years ("palace in Paris (1564–1883)"). */
const GONE = /\b(demolished|destroyed|defunct)\b|\(\d{3,4}\s?[–-]\s?\d{3,4}\)/i;

interface Rule {
  re: RegExp;
  category: Category;
  emoji: string;
  costCents: number;
  durationMin: number;
  tags: string[];
}

/** First matching rule wins; ordered from specific to generic. */
const RULES: Rule[] = [
  { re: /\b(market|bazaar|souk|food hall)\b/i, category: 'food', emoji: '🧺', costCents: 2_000, durationMin: 90, tags: [] },
  { re: /\b(restaurant|cafe|café|bakery|brewery|winery|vineyard|tea house|teahouse)\b/i, category: 'food', emoji: '🍽️', costCents: 3_500, durationMin: 90, tags: [] },
  { re: /\b(beach|bay|cove|lagoon|coast)\b/i, category: 'nature', emoji: '🏖️', costCents: 0, durationMin: 180, tags: [] },
  { re: /\b(mountain|peak|volcano|hill|trail|canyon|gorge|valley|glacier|cliff)\b/i, category: 'nature', emoji: '⛰️', costCents: 0, durationMin: 180, tags: ['hike', 'long-walk'] },
  { re: /\b(waterfall|lake|river|falls|cave|hot spring|onsen)\b/i, category: 'nature', emoji: '🏞️', costCents: 0, durationMin: 120, tags: [] },
  { re: /\b(garden|park|botanical|forest|reserve|national park|zoo|aquarium)\b/i, category: 'nature', emoji: '🌿', costCents: 1_000, durationMin: 120, tags: [] },
  { re: /\b(museum|gallery|art cent|exhibition)\b/i, category: 'sight', emoji: '🖼️', costCents: 2_000, durationMin: 120, tags: [] },
  { re: /\b(temple|shrine|pagoda|monastery|mosque|synagogue)\b/i, category: 'sight', emoji: '⛩️', costCents: 800, durationMin: 75, tags: ['stairs'] },
  { re: /\b(cathedral|church|basilica|chapel|abbey)\b/i, category: 'sight', emoji: '⛪', costCents: 500, durationMin: 60, tags: [] },
  { re: /\b(castle|palace|fort|fortress|citadel|villa|manor)\b/i, category: 'sight', emoji: '🏰', costCents: 2_000, durationMin: 120, tags: ['stairs'] },
  { re: /\b(ruins|archaeological|ancient|amphitheat|colosseum|forum|tomb)\b/i, category: 'sight', emoji: '🏛️', costCents: 2_000, durationMin: 120, tags: ['long-walk'] },
  { re: /\b(tower|skyscraper|observation|viewpoint|lookout|bridge)\b/i, category: 'sight', emoji: '🗼', costCents: 2_500, durationMin: 60, tags: [] },
  { re: /\b(monument|memorial|statue|landmark|square|plaza|piazza)\b/i, category: 'sight', emoji: '🗿', costCents: 0, durationMin: 45, tags: [] },
  { re: /\b(theatre|theater|opera|concert hall)\b/i, category: 'nightlife', emoji: '🎭', costCents: 5_000, durationMin: 150, tags: ['late-night'] },
  { re: /\b(theme park|amusement|water park)\b/i, category: 'activity', emoji: '🎢', costCents: 7_000, durationMin: 300, tags: ['long-walk'] },
  { re: /\b(shopping|mall|boutique|arcade|department store)\b/i, category: 'shopping', emoji: '🛍️', costCents: 3_000, durationMin: 90, tags: [] },
  { re: /\b(district|quarter|neighborhood|neighbourhood|old town|street)\b/i, category: 'sight', emoji: '🚶', costCents: 0, durationMin: 90, tags: ['long-walk'] },
  { re: /\b(island|harbour|harbor|port|pier|marina)\b/i, category: 'activity', emoji: '⛵', costCents: 2_500, durationMin: 180, tags: ['boat'] },
];

export interface Attraction {
  title: string;
  description: string;
  category: Category;
  emoji: string;
  estCostCents: number;
  costModel: CostModel;
  durationMin: number;
  location: Place;
  tags: string[];
  imageUrl: string | null;
}

/** Decides whether a Wikipedia article is a visitable place, and what kind. */
export function classifyAttraction(title: string, description: string): Omit<Attraction, 'title' | 'description' | 'location' | 'imageUrl'> | null {
  const text = `${title} ${description}`;
  if (!description || BAD.test(description) || /^(list|timeline|history) of/i.test(title) || / district$/i.test(title) || GONE.test(description)) return null;
  // The description says what a place IS ("Ancient Roman ruins"); the title can mislead ("Trajan's Market").
  const rule = RULES.find((r) => r.re.test(description)) ?? RULES.find((r) => r.re.test(text));
  if (!rule) return null;
  return { category: rule.category, emoji: rule.emoji, estCostCents: rule.costCents, costModel: 'perPerson', durationMin: rule.durationMin, tags: rule.tags };
}

/** Puts the places the rest of Wikipedia links to most (the Louvre) ahead of the merely relevant (a small square). */
export function famousFirst(famous: WikiPage[], relevant: WikiPage[]): WikiPage[] {
  const known = new Set(famous.map((p) => p.title));
  const byIndex = (a: WikiPage, b: WikiPage) => (a.index ?? 99) - (b.index ?? 99);
  return [...[...famous].sort(byIndex), ...relevant.filter((p) => !known.has(p.title)).sort(byIndex)].map((p, index) => ({ ...p, index }));
}

/** Wikipedia search pages → ranked, de-duplicated attractions near the destination. */
export function attractionsFromPages(pages: WikiPage[], center: { lat: number; lng: number }, destinationName: string, maxKm = 25, limit = 24, perCategory = 8): Attraction[] {
  const seen = new Set<string>();
  const dest = normalizeQuery(destinationName);
  const out: (Attraction & { rank: number })[] = [];
  for (const p of pages) {
    const geo = p.coordinates?.[0];
    if (!geo) continue;
    const km = haversineKm(center, { lat: geo.lat, lng: geo.lon });
    if (km > maxKm) continue;
    const title = p.title.replace(/\s*\(.*?\)\s*$/, '');
    const key = normalizeQuery(title);
    if (seen.has(key) || key === dest) continue;
    const kind = classifyAttraction(p.title, p.description ?? '');
    if (!kind) continue;
    seen.add(key);
    out.push({
      title,
      description: capitalize(p.description ?? ''),
      ...kind,
      location: { name: title, lat: geo.lat, lng: geo.lon },
      imageUrl: p.thumbnail?.source && isPlacePhoto(p.thumbnail.source) ? p.thumbnail.source : null,
      // Search relevance first (it already reflects how notable a page is), photos as a tiebreak.
      rank: (p.index ?? 99) - (p.thumbnail?.source && isPlacePhoto(p.thumbnail.source) ? 3 : 0),
    });
  }
  out.sort((a, b) => a.rank - b.rank);
  // Keep the mix varied: only so many of any one category.
  const perCat: Partial<Record<Category, number>> = {};
  const varied = out.filter((a) => {
    perCat[a.category] = (perCat[a.category] ?? 0) + 1;
    return (perCat[a.category] ?? 0) <= perCategory;
  });
  return varied.slice(0, limit).map(({ rank: _rank, ...a }) => a);
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Generic, localised ideas that Wikipedia can't supply (food tours, nights out, a free morning). */
export function localIdeas(destinationName: string): Omit<Attraction, 'location'>[] {
  const d = destinationName.split(',')[0].trim();
  return [
    { title: `Street-food crawl in ${d}`, description: 'Taste your way through the local favourites.', category: 'food', emoji: '🍢', estCostCents: 3_000, costModel: 'perPerson', durationMin: 150, tags: [], imageUrl: null },
    { title: `Dinner at a local favourite`, description: 'Book the place the locals actually go to.', category: 'food', emoji: '🍝', estCostCents: 4_500, costModel: 'perPerson', durationMin: 120, tags: [], imageUrl: null },
    { title: `Night out in ${d}`, description: 'Live music, rooftops or the best bar street in town.', category: 'nightlife', emoji: '🎶', estCostCents: 4_000, costModel: 'perPerson', durationMin: 180, tags: ['late-night', 'alcohol'], imageUrl: null },
    { title: `Sunrise or sunset viewpoint`, description: 'Find the best free view for golden hour.', category: 'nature', emoji: '🌅', estCostCents: 0, costModel: 'perPerson', durationMin: 60, tags: [], imageUrl: null },
    { title: `Cooking class`, description: 'Learn to make the signature dish of the region.', category: 'activity', emoji: '👩‍🍳', estCostCents: 6_500, costModel: 'perPerson', durationMin: 180, tags: [], imageUrl: null },
    { title: `Slow morning & spa`, description: 'A recharge halfway through the trip.', category: 'other', emoji: '🧖', estCostCents: 6_000, costModel: 'perPerson', durationMin: 120, tags: [], imageUrl: null },
  ];
}

/**
 * Maps a chosen place onto a bundled destination (for its curated deck and photos), if any. The
 * country must agree when it is known, so Rome, Georgia (USA) is not Rome, Italy.
 */
export function bundledKeyFor(name: string, country: string | null): DestinationKey {
  const n = normalizeQuery(name);
  const c = normalizeQuery(country ?? '');
  const inCountry = (...names: string[]) => !c || names.includes(c);
  if (n === 'kyoto' && inCountry('japan')) return 'kyoto';
  if ((n === 'rome' || n === 'roma') && inCountry('italy', 'italia')) return 'rome';
  if ((n.includes('amalfi') || n === 'positano') && inCountry('italy', 'italia')) return 'amalfi';
  if ((n.includes('cappadocia') || n === 'goreme') && inCountry('turkiye', 'turkey')) return 'cappadocia';
  if (n === 'maldives' || (c === 'maldives' && n === 'male')) return 'maldives';
  return 'other';
}

/* ───────────────────────────── Ranking ───────────────────────────── */

const KIND_WEIGHT: Record<PlaceKind, number> = { country: 3, city: 2.5, island: 2, region: 1.5, park: 1.5, landmark: 1, town: 0.5, area: 0 };

/**
 * Puts the place people most likely mean first: well-known destinations (the bundled popular list),
 * then bigger places (country, city…) over hamlets, then names that start with what was typed.
 * Photon's own order breaks ties. A popular place that matches the prefix but is missing from the
 * online results is added, so "barce" always offers Barcelona.
 */
export function rankPlaces(found: PlaceSuggestion[], query: string, popular: [string, string, string, number, number, PlaceKind][]): PlaceSuggestion[] {
  const q = normalizeQuery(query);
  const popularHits = searchOffline(query, popular, 3).filter((p) => normalizeQuery(p.name).startsWith(q));
  const famous = new Set(popular.map(([name, , country]) => `${normalizeQuery(name)}|${normalizeQuery(country)}`));
  const merged = [...found];
  for (const p of popularHits) {
    if (!merged.some((f) => normalizeQuery(f.name) === normalizeQuery(p.name) && normalizeQuery(f.country ?? '') === normalizeQuery(p.country ?? ''))) merged.push(p);
  }
  const score = (p: PlaceSuggestion) =>
    (famous.has(`${normalizeQuery(p.name)}|${normalizeQuery(p.country ?? '')}`) ? 5 : 0) + KIND_WEIGHT[p.kind] + (normalizeQuery(p.name).startsWith(q) ? 1 : 0);
  return merged
    .map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);
}
