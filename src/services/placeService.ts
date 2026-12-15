import { POPULAR_PLACES } from '@/data/places';
import {
  Attraction,
  attachWikiImages,
  attractionsFromPages,
  parsePhoton,
  rankPlaces,
  PlaceSuggestion,
  searchOffline,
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
const HEADERS = { 'Api-User-Agent': 'TogetherWeGo/1.0 (FBLA student project; no personal data)', Accept: 'application/json' };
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

/** One batched Wikipedia request for all suggestion photos (coordinates must agree). */
export async function addImages(places: PlaceSuggestion[], signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const missing = places.filter((p) => !imageCache.has(cacheKey(p)));
  if (missing.length > 0) {
    try {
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
          titles: [...new Set(missing.map((p) => p.name))].join('|'),
        })}`,
        signal,
      )) as { query?: { pages?: WikiPage[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] } };
      const pages = json.query?.pages ?? [];
      const matched = attachWikiImages(missing, pages, json.query?.redirects, json.query?.normalized);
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

const nearbyCache = new Map<string, Attraction[]>();

/**
 * Famous sights near a destination: ONE search request (Wikipedia asks apps to keep request
 * volume low), ranked by how notable each page is, cached per place. Returns [] when offline —
 * callers fall back to the bundled generic deck.
 */
export async function nearbyAttractions(center: { lat: number; lng: number }, destinationName: string, radiusKm = 20): Promise<Attraction[]> {
  const key = `${center.lat.toFixed(3)},${center.lng.toFixed(3)}`;
  const cached = nearbyCache.get(key);
  if (cached) return cached;
  try {
    const json = (await getJson(
      `${WIKI}?${qs({
        action: 'query',
        format: 'json',
        formatversion: 2,
        origin: '*',
        generator: 'search',
        gsrsearch: `nearcoord:${radiusKm}km,${center.lat.toFixed(4)},${center.lng.toFixed(4)} ${SIGHT_WORDS}`,
        gsrlimit: 50,
        prop: 'pageimages|description|coordinates',
        piprop: 'thumbnail',
        pithumbsize: 640,
        pilimit: 50,
        colimit: 50,
      })}`,
    )) as { query?: { pages?: WikiPage[] } };
    const found = attractionsFromPages(json.query?.pages ?? [], center, destinationName, radiusKm + 5);
    nearbyCache.set(key, found);
    return found;
  } catch {
    return [];
  }
}
