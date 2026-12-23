import { POPULAR_PLACES } from '@/data/places';
import { parsePhotonSpots } from '@/logic/aiImport';
import {
  Attraction,
  attachTourismImages,
  attachWikiImages,
  attractionsFromPages, famousFirst,
  parsePhoton,
  rankPlaces,
  PlaceSuggestion,
  searchOffline,
  tourismTitle,
  WikiPage,
} from '@/logic/places';

/**
 * Destination search for "every place on Earth" — the network half.
 *
 *   Photon (photon.komoot.io)      OpenStreetMap place autocomplete. Free, no API key.
 *   Wikipedia (en.wikipedia.org)   Place photos and famous sights nearby. Free, no API key.
 *
 * PRIVACY: only what you type into the search box (and the chosen place's coordinates) is sent —
 * never your name, trips or location. Everything has a timeout and an offline fallback, so the
 * app keeps working with no signal.
 */

const PHOTON = 'https://photon.komoot.io/api/';
const WIKI = 'https://en.wikipedia.org/w/api.php';
const HEADERS = { 'Api-User-Agent': 'Atlas/1.0 (FBLA student project; no personal data)', Accept: 'application/json' };
const TIMEOUT_MS = 7000;

const searchCache = new Map<string, PlaceSuggestion[]>();
const imageCache = new Map<string, string | null>();

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

function qs(params: Record<string, string | number>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

export interface SearchResult {
  places: PlaceSuggestion[];
  offline: boolean;
}

/**
 * Live search. Falls back to the bundled popular list when the network isn't there.
 * `onEarly` gets the places as soon as they're found, before their photos arrive, so the list
 * can appear right away instead of waiting on the slower photo request.
 */
export async function searchPlaces(query: string, signal?: AbortSignal, onEarly?: (places: PlaceSuggestion[]) => void): Promise<SearchResult> {
  const q = query.trim();
  if (q.length < 2) return { places: [], offline: false };
  const key = q.toLowerCase();
  const cached = searchCache.get(key);
  if (cached) return { places: cached, offline: false };
  try {
    const json = await getJson(`${PHOTON}?${qs({ q, limit: 12, lang: 'en' })}`, signal);
    const found = rankPlaces(parsePhoton(json), q, POPULAR_PLACES).slice(0, 8);
    if (found.length > 0 && !signal?.aborted) onEarly?.(found);
    const withImages = await addImages(found, signal);
    searchCache.set(key, withImages);
    return { places: withImages, offline: false };
  } catch (e) {
    if ((e as Error)?.name === 'AbortError' && signal?.aborted) throw e;
    return { places: searchOffline(q, POPULAR_PLACES), offline: true };
  }
}

/** Wikipedia articles by title, with their lead photo, pin and short description (one request). */
export async function wikiPages(titles: string[], signal?: AbortSignal): Promise<{ pages: WikiPage[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] }> {
  const json = (await getJson(
    `${WIKI}?${qs({
      action: 'query',
      format: 'json',
      formatversion: 2,
      redirects: 1,
      origin: '*',
      prop: 'pageimages|coordinates|description',
      piprop: 'thumbnail',
      pithumbsize: 640,
      pilimit: 50,
      colimit: 50,
      titles: [...new Set(titles)].join('|'),
    })}`,
    signal,
  )) as { query?: { pages?: WikiPage[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] } };
  return { pages: json.query?.pages ?? [], redirects: json.query?.redirects, normalized: json.query?.normalized };
}

/**
 * Suggestion photos: one batched request for the places' own articles, then one for the "Tourism in …"
 * articles of any whose own image is a flag or map. Coordinates must agree; no photo beats a wrong one.
 */
export async function addImages(places: PlaceSuggestion[], signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const missing = places.filter((p) => !imageCache.has(cacheKey(p)));
  if (missing.length > 0) {
    try {
      const own = await wikiPages(missing.map((p) => p.name), signal);
      let matched = attachWikiImages(missing, own.pages, own.redirects, own.normalized);
      const needTourism = matched.filter((m) => !m.imageUrl && m.wikiTitle);
      if (needTourism.length > 0) {
        const t = await wikiPages(needTourism.map((m) => tourismTitle(m.wikiTitle!)), signal);
        matched = attachTourismImages(matched, t.pages, t.redirects, t.normalized);
      }
      for (const m of matched) imageCache.set(cacheKey(m), m.imageUrl);
    } catch {
      // Photos are a nice-to-have: show the list without them.
    }
  }
  return places.map((p) => ({ ...p, imageUrl: imageCache.get(cacheKey(p)) ?? p.imageUrl }));
}

function cacheKey(p: PlaceSuggestion): string {
  return `${p.name}|${p.lat.toFixed(2)}|${p.lng.toFixed(2)}`;
}

/** The popular list (for an empty search box), with photos filled in when online. */
export async function popularPlaces(signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const base = POPULAR_PLACES.slice(0, 12).map(([name, subtitle, country, lat, lng, kind]) => ({
    id: `pop-${name}`,
    name,
    subtitle,
    country,
    kind,
    lat,
    lng,
    imageUrl: null,
    wikiTitle: null,
    source: 'offline' as const,
  }));
  return addImages(base, signal);
}

const SIGHT_WORDS =
  'museum OR temple OR shrine OR cathedral OR castle OR palace OR monument OR ruins OR tower OR park OR garden OR beach OR mountain OR lake OR waterfall OR viewpoint OR island OR market OR square OR district OR theatre OR zoo OR aquarium';

const nearbyCache = new Map<string, WikiPage[]>();

/**
 * Famous sights near a destination: ONE search request (Wikipedia asks apps to keep request
 * volume low), ranked by how notable each page is, cached per place. Returns [] when offline —
 * callers fall back to the bundled generic deck.
 */
export async function nearbyAttractions(center: { lat: number; lng: number }, destinationName: string, radiusKm = 20, max: { total?: number; perCategory?: number } = {}): Promise<Attraction[]> {
  const key = `${center.lat.toFixed(3)},${center.lng.toFixed(3)},${radiusKm}`;
  let pages = nearbyCache.get(key);
  if (!pages) {
    // Either search can fail without losing the other.
    const [famous, relevant] = await Promise.all([sightPages(center, radiusKm, 'incoming_links_desc'), sightPages(center, radiusKm, 'relevance')]);
    pages = famousFirst(famous ?? [], relevant ?? []);
    if (famous && relevant) nearbyCache.set(key, pages);
  }
  return attractionsFromPages(pages, center, destinationName, radiusKm + 5, max.total, max.perCategory);
}

async function sightPages(center: { lat: number; lng: number }, radiusKm: number, sort: 'relevance' | 'incoming_links_desc'): Promise<WikiPage[] | null> {
  try {
    const json = (await getJson(
      `${WIKI}?${qs({
        action: 'query',
        format: 'json',
        formatversion: 2,
        origin: '*',
        generator: 'search',
        gsrsearch: `nearcoord:${radiusKm}km,${center.lat.toFixed(4)},${center.lng.toFixed(4)} ${SIGHT_WORDS}`,
        gsrsort: sort,
        gsrlimit: 50,
        prop: 'pageimages|description|coordinates',
        piprop: 'thumbnail',
        pithumbsize: 640,
        pilimit: 50,
        colimit: 50,
      })}`,
    )) as { query?: { pages?: WikiPage[] } };
    return json.query?.pages ?? [];
  } catch {
    return null;
  }
}

/**
 * Single spots (a restaurant, a shrine, a beach) for AI import, biased toward `near` (the trip),
 * with a Wikipedia photo when one is close enough to count as the same place.
 */
export async function searchSpots(query: string, near?: { lat: number; lng: number } | null, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const json = await getJson(`${PHOTON}?${qs({ q, limit: 10, lang: 'en', ...(near ? { lat: near.lat, lon: near.lng, zoom: 10 } : {}) })}`, signal);
  return addImages(parsePhotonSpots(json).slice(0, 5), signal);
}
