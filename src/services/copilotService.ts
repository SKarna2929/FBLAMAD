import type { Doc, SwipeCard, Trip , NeedFlag, ComfortTier, ItineraryItem, TravelVibeId } from '@/models';
import { paths } from '@/data/paths';
import { getStore, useDataStore } from '@/data/session';
import { buildPlan, buildProfile, DayPlan, parsePrompt, planStops, QuizAnswers, rankSuggestions, Suggestion, TasteProfile } from '@/logic/copilot';
import type { ConsensusStatus } from '@/logic/consensus';
import { dayIdeas, isDayIdea } from '@/logic/dayIdeas';
import { daysInRange, todayIso } from '@/logic/dates';
import { localIdeas, normalizeQuery } from '@/logic/places';
import { me } from './me';
import { newId } from './ids';
import { saveItem } from './itineraryService';
import { nearbyAttractions } from './placeService';

/**
 * Atlas AI glue: gathers candidate places, runs the on-device engine, and turns a plan into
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
  const fame = new Map<string, number>();
  const center = trip.place ? { lat: trip.place.lat, lng: trip.place.lng } : centroid(deck);
  if (center && useDataStore.getState().online) {
    try {
      // A long trip needs more places than the deck does; a remote spot or a whole country, a wider look.
      const name = trip.place?.name ?? trip.destination.split(',')[0];
      const max = { total: 60, perCategory: 25 };
      let nearby = await nearbyAttractions(center, name, 20, max);
      if (nearby.length < 10) nearby = await nearbyAttractions(center, name, 40, max);
      const have = new Set(deck.map((c) => normalizeQuery(c.title)));
      const now = Date.now();
      nearby.forEach((a, i) => {
        fame.set(normalizeQuery(a.title), i);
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
  // Best-known places first; the deck is already in that order, so its place there stands in when offline.
  const order = new Map(out.map((c, i) => [c.id, fame.get(normalizeQuery(c.title)) ?? i]));
  return out.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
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

/**
 * Stops from your last Atlas AI plan that nobody has touched since (no edits, answers or votes).
 * A new plan takes their place; anything someone changed is kept and planned around.
 */
export function replaceableItems(items: ItineraryItem[], uid: string, today = todayIso()): ItineraryItem[] {
  return items.filter((i) => i.tags.includes('copilot') && i.proposedBy === uid && i.updatedAt === i.createdAt && !i.decisionId && i.day != null && i.day >= today);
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
  const ranked = rankSuggestions(input.candidates, profile, { memberCount: input.memberCount, consensus: input.consensus, seed, famousFirst: true });
  const today = todayIso();
  const from = input.trip.startDate > today ? input.trip.startDate : today <= input.trip.endDate ? today : input.trip.startDate;
  const replaced = new Set(replaceableItems(input.existing, me().uid, today).map((i) => i.id));
  const existing = input.existing.filter((i) => !replaced.has(i.id));
  const place = input.trip.place?.name ?? input.trip.destination;
  const fillers = rankSuggestions(dayIdeas(place, input.trip.id), profile, { memberCount: input.memberCount, seed });
  const plan = buildPlan(daysInRange(from, input.trip.endDate), ranked, existing, profile, fillers);
  const planned = new Set(planStops(plan).map((p) => p.stop.card.id));
  const onItinerary = new Set(existing.filter((i) => i.status !== 'cancelled' && i.cardId).map((i) => i.cardId));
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
  // Ideas get a new id when they join the deck, so a second plan has to recognise them by name.
  const same = store.list<SwipeCard>(paths.coll(trip.id, 'cards')).find((c) => normalizeQuery(c.title) === normalizeQuery(card.title));
  if (same) return same;
  const real: SwipeCard = { ...card, id: card.id.startsWith('cand-') ? newId() : card.id, source: { kind: 'copilot', addedBy: me().uid }, updatedAt: Date.now() };
  store.set(paths.doc(trip.id, 'cards', real.id), real);
  return real;
}

/**
 * Adds the plan to the itinerary. Organizers add confirmed plans; travelers add proposals the
 * organizer can confirm. Every stop goes through the normal validator — anything that no longer
 * fits (someone edited the itinerary meanwhile) is skipped and counted. Untouched stops from your
 * last plan are taken off first, so planning again replaces it instead of piling on top.
 */
export function applyPlan(trip: Trip, plan: DayPlan[], isOrganizer: boolean): { added: number; skipped: number } {
  let added = 0;
  let skipped = 0;
  const store = getStore();
  store.batch(() => {
    for (const old of replaceableItems(store.list<ItineraryItem>(paths.coll(trip.id, 'items')), me().uid)) store.remove(paths.doc(trip.id, 'items', old.id));
    for (const { day, stop } of planStops(plan)) {
      const card = isDayIdea(stop.card) ? stop.card : ensureInDeck(trip, stop.card);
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
          cardId: isDayIdea(card) ? null : card.id,
          decisionId: null,
          notes: stop.reasons.length ? `Atlas AI: ${stop.reasons.join(' · ')}` : undefined,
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
      if (isDayIdea(c)) continue;
      const before = store.list(paths.coll(trip.id, 'cards')).length;
      ensureInDeck(trip, c);
      if (store.list(paths.coll(trip.id, 'cards')).length > before) n++;
    }
  });
  return n;
}
