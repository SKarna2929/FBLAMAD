import type { Doc, SwipeCard, Trip , NeedFlag, ComfortTier, ItineraryItem, TravelVibeId } from '@/models';
import { paths } from '@/data/paths';
import { getStore, useDataStore } from '@/data/session';
import { buildPlan, buildProfile, DayPlan, parsePrompt, planStops, QuizAnswers, rankSuggestions, Suggestion, TasteProfile } from '@/logic/copilot';
import type { ConsensusStatus } from '@/logic/consensus';
import { daysInRange, todayIso } from '@/logic/dates';
import { localIdeas, normalizeQuery } from '@/logic/places';
import { me } from './me';
import { newId } from './ids';
import { saveItem } from './itineraryService';
import { nearbyAttractions } from './placeService';

/**
 * Trip Copilot glue: gathers candidate places, runs the on-device engine, and turns a plan into
 * real itinerary items. Your answers and plans are stored ONLY on this phone (`local/` paths are
 * never synced) — the crew sees what you add to the trip, not how you described your taste.
 */

export interface CopilotSession extends Doc {
  tripId: string;
  mode: 'voice' | 'quiz';
  prompt: string;
  quiz: QuizAnswers | null;
  profile: TasteProfile;
  plan: DayPlan[];
  more: Suggestion[];
  seed: number;
  createdAt: number;
  /** Set once the plan has been added to the itinerary, so it can't be added twice. */
  appliedAt?: number | null;
}

const sessionPath = (uid: string, tripId: string) => paths.local(`copilot/${uid.replace(/[^A-Za-z0-9_-]/g, '_')}_${tripId}`);

export function loadSession(tripId: string): CopilotSession | null {
  return getStore().get<CopilotSession>(sessionPath(me().uid, tripId)) ?? null;
}

export function clearSession(tripId: string): void {
  getStore().remove(sessionPath(me().uid, tripId));
}

/** The deck, plus famous places near the destination that aren't in the deck yet (when online). */
export async function gatherCandidates(trip: Trip, deck: SwipeCard[]): Promise<SwipeCard[]> {
  const out = [...deck];
  const center = trip.place ? { lat: trip.place.lat, lng: trip.place.lng } : centroid(deck);
  if (center && useDataStore.getState().online) {
    try {
      const nearby = await nearbyAttractions(center, trip.place?.name ?? trip.destination.split(',')[0]);
      const have = new Set(deck.map((c) => normalizeQuery(c.title)));
      const now = Date.now();
      nearby.forEach((a, i) => {
        if (have.has(normalizeQuery(a.title))) return;
        out.push({
          id: `cand-${normalizeQuery(a.title).replace(/[^a-z0-9]+/g, '-')}`,
          tripId: trip.id,
          title: a.title,
          emoji: a.emoji,
          category: a.category,
          description: a.description,
          estCostCents: a.estCostCents,
          costModel: a.costModel,
          durationMin: a.durationMin,
          location: a.location,
          tags: a.tags,
          imageUrl: a.imageUrl,
          source: { kind: 'copilot', addedBy: me().uid },
          createdAt: now + i,
          updatedAt: now + i,
        });
      });
    } catch {
      // Offline or rate-limited: fall back to the deck and the local ideas below.
    }
  }
  // A few destination-tailored ideas (food crawl, night out, sunset…) that work with no network.
  const have = new Set(out.map((c) => normalizeQuery(c.title)));
  const name = trip.place?.name ?? trip.destination.split(',')[0];
  localIdeas(name).forEach((idea, i) => {
    if (have.has(normalizeQuery(idea.title))) return;
    out.push({
      id: `cand-idea-${i}`,
      tripId: trip.id,
      ...idea,
      location: null,
      source: { kind: 'copilot', addedBy: me().uid },
      createdAt: i,
      updatedAt: i,
    });
  });
  return out;
}

/** Middle of the deck's places — the search centre for trips created before destination search. */
function centroid(cards: SwipeCard[]): { lat: number; lng: number } | null {
  const pts = cards.map((c) => c.location).filter((p): p is { name: string; lat: number; lng: number } => typeof p?.lat === 'number' && typeof p?.lng === 'number');
  if (pts.length === 0) return null;
  const sorted = (k: 'lat' | 'lng') => pts.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(pts.length / 2)];
  return { lat: sorted('lat'), lng: sorted('lng') };
}

export interface RunInput {
  trip: Trip;
  mode: 'voice' | 'quiz';
  prompt: string;
  quiz: QuizAnswers | null;
  candidates: SwipeCard[];
  existing: ItineraryItem[];
  memberCount: number;
  consensus: Map<string, ConsensusStatus>;
  vibes: TravelVibeId[];
  needs: NeedFlag[];
  groupTier: ComfortTier | null;
  seed?: number;
}

/** Runs the engine and saves the result on this device. Pure apart from the save. */
export function runCopilot(input: RunInput): CopilotSession {
  const profile = buildProfile({
    quiz: input.quiz,
    prompt: input.prompt.trim() ? parsePrompt(input.prompt) : null,
    vibes: input.vibes,
    needs: input.needs,
    groupTier: input.groupTier,
  });
  const seed = input.seed ?? 0;
  const ranked = rankSuggestions(input.candidates, profile, { memberCount: input.memberCount, consensus: input.consensus, seed });
  const today = todayIso();
  const from = input.trip.startDate > today ? input.trip.startDate : today <= input.trip.endDate ? today : input.trip.startDate;
  const plan = buildPlan(daysInRange(from, input.trip.endDate), ranked, input.existing, profile);
  const planned = new Set(planStops(plan).map((p) => p.stop.card.id));
  const onItinerary = new Set(input.existing.filter((i) => i.status !== 'cancelled' && i.cardId).map((i) => i.cardId));
  const now = Date.now();
  const session: CopilotSession = {
    id: input.trip.id,
    tripId: input.trip.id,
    mode: input.mode,
    prompt: input.prompt,
    quiz: input.quiz,
    profile,
    plan,
    more: ranked.filter((s) => !planned.has(s.card.id) && !onItinerary.has(s.card.id) && s.score >= 1).slice(0, 8),
    seed,
    createdAt: now,
    updatedAt: now,
  };
  getStore().set(sessionPath(me().uid, input.trip.id), session);
  return session;
}

/** Makes sure a candidate card exists in the group deck (so the crew can swipe on it too). */
export function ensureInDeck(trip: Trip, card: SwipeCard): SwipeCard {
  const store = getStore();
  if (store.get(paths.doc(trip.id, 'cards', card.id))) return card;
  const real: SwipeCard = { ...card, id: card.id.startsWith('cand-') ? newId() : card.id, source: { kind: 'copilot', addedBy: me().uid }, updatedAt: Date.now() };
  store.set(paths.doc(trip.id, 'cards', real.id), real);
  return real;
}

/**
 * Adds the plan to the itinerary. Organizers add confirmed plans; travelers add proposals the
 * organizer can confirm. Every stop goes through the normal validator — anything that no longer
 * fits (someone edited the itinerary meanwhile) is skipped and counted.
 */
export function applyPlan(trip: Trip, plan: DayPlan[], isOrganizer: boolean): { added: number; skipped: number } {
  let added = 0;
  let skipped = 0;
  const store = getStore();
  store.batch(() => {
    for (const { day, stop } of planStops(plan)) {
      const card = ensureInDeck(trip, stop.card);
      try {
        saveItem(trip, {
          title: card.title,
          emoji: card.emoji,
          kind: card.category === 'food' ? 'food' : 'activity',
          status: isOrganizer ? 'confirmed' : 'proposed',
          day,
          startTime: stop.startTime,
          durationMin: card.durationMin,
          location: card.location ?? null,
          estCostCents: card.estCostCents,
          costModel: card.costModel,
          travelMode: 'transit',
          tags: [...card.tags, 'copilot'],
          cardId: card.id,
          decisionId: null,
          notes: stop.reasons.length ? `Copilot: ${stop.reasons.join(' · ')}` : undefined,
        });
        added++;
      } catch {
        skipped++;
      }
    }
    const path = sessionPath(me().uid, trip.id);
    const session = store.get<CopilotSession>(path);
    if (session && added > 0) store.set(path, { ...session, appliedAt: Date.now(), updatedAt: Date.now() });
  });
  return { added, skipped };
}

/** Sends picks to the group deck so everyone can swipe on them. Returns how many were new. */
export function sendToDeck(trip: Trip, cards: SwipeCard[]): number {
  const store = getStore();
  let n = 0;
  store.batch(() => {
    for (const c of cards) {
      if (!store.get(paths.doc(trip.id, 'cards', c.id))) {
        ensureInDeck(trip, c);
        n++;
      }
    }
  });
  return n;
}
