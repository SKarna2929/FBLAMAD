import type { Category, SocialPlatform, SwipeCard, Trip } from '@/models';
import { isSupabaseConfigured, getSupabase } from '@/config/supabase';
import {
  bookingDrafts,
  type BookingRow,
  dedupeAgainstDeck,
  distanceWarning,
  normalizeBookingResult,
  normalizePlaceResult,
  parseImportUrl,
  type PlaceCandidate,
  searchQueryFor,
} from '@/logic/aiImport';
import type { PlaceSuggestion } from '@/logic/places';
import { useAuthStore } from '@/stores/authStore';
import { ActionError } from './me';
import { searchSpots } from './placeService';

/**
 * AI import: the `import-ai` Edge Function reads a link or a confirmation; this module checks what
 * comes back, finds each place on the map, and builds what the user can then choose to add.
 */

export interface ImportDeps {
  invoke(body: Record<string, unknown>): Promise<unknown>;
  search(query: string, near?: { lat: number; lng: number } | null): Promise<PlaceSuggestion[]>;
}

export interface LocatedPlace {
  candidate: PlaceCandidate;
  place: PlaceSuggestion | null;
  warning: string | null;
  duplicate: 'link' | 'place' | null;
}

export interface LinkImport {
  found: LocatedPlace[];
  material: { title: string | null; image: string | null; platform: SocialPlatform };
}

export type BookingInput =
  | { text: string }
  | { image: { mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string } }
  | { pdf: { data: string } };

/** Needs the real backend and a signed-in account (the server checks too). */
export function aiImportAvailable(): boolean {
  return isSupabaseConfigured && useAuthStore.getState().user != null;
}

async function readServerError(e: unknown): Promise<string | null> {
  const ctx = (e as { context?: { json?: () => Promise<unknown> } })?.context;
  if (ctx?.json) {
    try {
      const body = (await ctx.json()) as { error?: unknown };
      if (typeof body?.error === 'string') return body.error;
    } catch {
      // Not JSON.
    }
  }
  return null;
}

export const defaultDeps: ImportDeps = {
  async invoke(body) {
    const { data, error } = await getSupabase().functions.invoke('import-ai', { body });
    if (error) throw new ActionError((await readServerError(error)) ?? 'Import didn’t work this time. Try again.');
    return data;
  },
  search: (q, near) => searchSpots(q, near),
};

async function call(deps: ImportDeps, body: Record<string, unknown>): Promise<unknown> {
  try {
    return await deps.invoke(body);
  } catch (e) {
    throw e instanceof ActionError ? e : new ActionError(e instanceof Error && e.message ? e.message : 'Import didn’t work this time. Try again.');
  }
}

/** The first search hit in the place's country (or the first hit when the AI gave no country). */
function pick(candidate: PlaceCandidate, hits: PlaceSuggestion[]): PlaceSuggestion | null {
  if (hits.length === 0) return null;
  if (!candidate.country) return hits[0];
  const c = candidate.country.toLowerCase();
  return hits.find((h) => (h.country ?? '').toLowerCase() === c) ?? null;
}

export async function importLink(trip: Trip, url: string, deck: SwipeCard[], deps: ImportDeps = defaultDeps): Promise<LinkImport> {
  const parsed = parseImportUrl(url);
  if (!parsed.ok) throw new ActionError(parsed.error);
  const json = await call(deps, { kind: 'link', url: parsed.url, destination: trip.destination });
  const candidates = normalizePlaceResult(json);
  const found = await Promise.all(
    candidates.map(async (candidate): Promise<LocatedPlace> => {
      let place: PlaceSuggestion | null = null;
      try {
        place = pick(candidate, await deps.search(searchQueryFor(candidate), trip.place ?? null));
      } catch {
        // Offline map search: still offer the name.
      }
      return {
        candidate,
        place,
        warning: place ? distanceWarning(place, trip) : null,
        duplicate: dedupeAgainstDeck(deck, parsed.url, candidate.name),
      };
    }),
  );
  const m = (json && typeof json === 'object' ? (json as { material?: Record<string, unknown> }).material : null) ?? {};
  return {
    found,
    material: {
      title: typeof m.title === 'string' ? m.title : null,
      image: typeof m.image === 'string' && m.image.startsWith('https://') ? m.image : null,
      platform: parsed.platform,
    },
  };
}

export async function importBooking(trip: Trip, input: BookingInput, deps: ImportDeps = defaultDeps): Promise<BookingRow[]> {
  if ('text' in input && !input.text.trim()) throw new ActionError('Paste a confirmation, or pick a screenshot or PDF.');
  const json = await call(deps, { kind: 'booking', destination: trip.destination, startDate: trip.startDate, endDate: trip.endDate, ...input });
  return bookingDrafts(normalizeBookingResult(json), trip);
}

const EMOJI: Record<Category, string> = { food: '🍜', sight: '🏛️', activity: '🎟️', nightlife: '🍸', nature: '🌿', shopping: '🛍️', other: '📍' };

/** The deck card for a place the user chose to add. */
export function importedPlaceCard(trip: Trip, f: LocatedPlace, url: string, platform: SocialPlatform, uid: string, id: string, now: number): SwipeCard {
  const c = f.candidate;
  return {
    id,
    tripId: trip.id,
    title: c.name,
    category: c.category,
    emoji: EMOJI[c.category],
    description: c.evidence || undefined,
    estCostCents: 0,
    costModel: 'perPerson',
    durationMin: 90,
    location: f.place ? { name: c.name, lat: f.place.lat, lng: f.place.lng } : { name: [c.name, c.area ?? c.city].filter(Boolean).join(', ') },
    ...(f.place?.imageUrl ? { imageUrl: f.place.imageUrl } : {}),
    tags: [],
    source: { kind: 'link', url, platform, addedBy: uid },
    createdAt: now,
    updatedAt: now,
  };
}
