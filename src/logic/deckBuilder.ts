import type { Category, SwipeCard, Swipe, TravelVibeId } from '@/models';

/**
 * Decides the order a traveler sees the deck in:
 *   1. cards they've already swiped are skipped;
 *   2. categories that match their travel vibes come first;
 *   3. categories are interleaved round-robin so nobody swipes ten restaurants in a row;
 *   4. member-added and link cards surface early (someone cared enough to add them).
 */
export const VIBE_CATEGORIES: Record<TravelVibeId, Category[]> = {
  adventure: ['activity', 'nature'],
  foodie: ['food'],
  culture: ['sight'],
  beach: ['nature', 'activity'],
  nightlife: ['nightlife'],
  photo: ['sight', 'nature'],
  nature: ['nature'],
  shopping: ['shopping'],
  wellness: ['other', 'nature'],
  roadtrip: ['activity', 'sight'],
};

export function categoryWeights(vibes: TravelVibeId[]): Partial<Record<Category, number>> {
  const w: Partial<Record<Category, number>> = {};
  vibes.forEach((v, i) => {
    for (const c of VIBE_CATEGORIES[v] ?? []) w[c] = (w[c] ?? 0) + (3 - Math.min(i, 2));
  });
  return w;
}

export function orderDeck(cards: SwipeCard[], swipes: Swipe[], uid: string, vibes: TravelVibeId[]): SwipeCard[] {
  const done = new Set(swipes.filter((s) => s.uid === uid).map((s) => s.cardId));
  const remaining = cards.filter((c) => !done.has(c.id));
  const weights = categoryWeights(vibes);

  const groups = new Map<Category, SwipeCard[]>();
  for (const c of [...remaining].sort(cardOrder)) {
    const g = groups.get(c.category) ?? [];
    g.push(c);
    groups.set(c.category, g);
  }
  const categories = [...groups.keys()].sort(
    (a, b) => (weights[b] ?? 0) - (weights[a] ?? 0) || (groups.get(b)!.length - groups.get(a)!.length) || a.localeCompare(b),
  );

  const out: SwipeCard[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const cat of categories) {
      const next = groups.get(cat)!.shift();
      if (next) {
        out.push(next);
        added = true;
      }
    }
  }
  return out;
}

function cardOrder(a: SwipeCard, b: SwipeCard): number {
  const pri = (c: SwipeCard) => (c.source.kind === 'catalog' ? 1 : 0);
  return pri(a) - pri(b) || a.createdAt - b.createdAt || a.id.localeCompare(b.id);
}

/** How far through the deck a traveler is. */
export function deckProgress(cards: SwipeCard[], swipes: Swipe[], uid: string): { done: number; total: number } {
  const ids = new Set(cards.map((c) => c.id));
  const done = new Set(swipes.filter((s) => s.uid === uid && ids.has(s.cardId)).map((s) => s.cardId)).size;
  return { done, total: cards.length };
}
