import { nearbyAttractions, wikiPages } from './placeService';
import { Attraction, attachTourismImages, attachWikiImages, isPlacePhoto, PlaceKind, PlaceSuggestion, WikiPage } from '@/logic/places';

/**
 * A real photo of one place, or none. Tried in order, each of them a photo of that same place:
 *
 *   1. The place's own Wikipedia photo (its pin must agree, so Paris, Texas never gets Paris, France).
 *   2. The photo of its "Tourism in …" article, for countries and regions whose image is a flag or map.
 *   3. The photo of the best-known sight there (Tanah Lot for Bali).
 *
 * When none exists the answer is null and the screen shows no photo. It never borrows another
 * place's picture.
 */

export interface PhotoPlace {
  name: string;
  country: string | null;
  /** Unknown for trips saved before places had a kind; a region's distance allowance is used. */
  kind?: PlaceKind;
  lat: number;
  lng: number;
  imageUrl?: string | null;
}

export interface PhotoDeps {
  pages(titles: string[]): Promise<{ pages: WikiPage[]; redirects?: { from: string; to: string }[]; normalized?: { from: string; to: string }[] }>;
  nearby(center: { lat: number; lng: number }, name: string): Promise<Attraction[]>;
}

const cache = new Map<string, Promise<string | null>>();

export function findPlacePhoto(place: PhotoPlace, deps?: PhotoDeps): Promise<string | null> {
  if (place.imageUrl && isPlacePhoto(place.imageUrl)) return Promise.resolve(place.imageUrl);
  if (deps) return resolve(place, deps);
  const key = `${place.name}|${place.lat.toFixed(2)}|${place.lng.toFixed(2)}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = resolve(place, liveDeps()).catch(() => {
      cache.delete(key); // a failed lookup (offline) is retried next time
      return null;
    });
    cache.set(key, hit);
  }
  return hit;
}

async function resolve(place: PhotoPlace, deps: PhotoDeps): Promise<string | null> {
  const s: PlaceSuggestion = { id: place.name, name: place.name, subtitle: '', country: place.country, kind: place.kind ?? 'region', lat: place.lat, lng: place.lng, imageUrl: null, wikiTitle: null, source: 'online' };
  const own = await deps.pages([place.name]);
  const [matched] = attachWikiImages([s], own.pages, own.redirects, own.normalized);
  if (matched.imageUrl) return matched.imageUrl;
  if (matched.wikiTitle) {
    const tourism = await deps.pages([`Tourism in ${matched.wikiTitle}`]);
    const [t] = attachTourismImages([matched], tourism.pages, tourism.redirects, tourism.normalized);
    if (t.imageUrl) return t.imageUrl;
  }
  // Sights are found by the place's own coordinates, so they are always in this place.
  const sights = await deps.nearby({ lat: place.lat, lng: place.lng }, place.name);
  return sights.find((a) => a.imageUrl && isPlacePhoto(a.imageUrl))?.imageUrl ?? null;
}

function liveDeps(): PhotoDeps {
  return { pages: (titles) => wikiPages(titles), nearby: (c, name) => nearbyAttractions(c, name) };
}
