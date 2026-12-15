import type { AvatarBubble, TravelPace, TravelVibeId } from '@/models';

export interface VibeOption {
  id: TravelVibeId;
  emoji: string;
  label: string;
  blurb: string;
  bubble: AvatarBubble;
}

export interface PaceOption {
  id: TravelPace;
  emoji: string;
  label: string;
  blurb: string;
}

export const MAX_VIBES = 3;

/** Travel vibes seed each traveler's Swipe to Shape deck (Phase 3). */
export const VIBES: VibeOption[] = [
  { id: 'adventure', emoji: '🧗', label: 'Adventurer', blurb: 'Hikes, heights & adrenaline', bubble: 'peach' },
  { id: 'foodie', emoji: '🍜', label: 'Foodie', blurb: 'Street eats to tasting menus', bubble: 'sunbeam' },
  { id: 'culture', emoji: '🏛️', label: 'Culture buff', blurb: 'Museums, history & local life', bubble: 'lilac' },
  { id: 'beach', emoji: '🏖️', label: 'Beach mode', blurb: 'Sun, sand, zero alarms', bubble: 'sky' },
  { id: 'nightlife', emoji: '🌃', label: 'Night owl', blurb: 'Rooftops, live music, late nights', bubble: 'night' },
  { id: 'photo', emoji: '📸', label: 'Photo hunter', blurb: 'Golden hours & hidden views', bubble: 'bubblegum' },
  { id: 'nature', emoji: '🌲', label: 'Nature lover', blurb: 'Parks, lakes & wildlife', bubble: 'mint' },
  { id: 'shopping', emoji: '🛍️', label: 'Shopper', blurb: 'Markets, boutiques & souvenirs', bubble: 'bubblegum' },
  { id: 'wellness', emoji: '🧘', label: 'Wellness', blurb: 'Spas, yoga & slow mornings', bubble: 'cloud' },
  { id: 'roadtrip', emoji: '🚐', label: 'Road tripper', blurb: 'Scenic drives & pit stops', bubble: 'sand' },
];

export const PACES: PaceOption[] = [
  { id: 'chill', emoji: '🐢', label: 'Chill', blurb: 'One or two plans a day, lots of downtime.' },
  { id: 'balanced', emoji: '⚖️', label: 'Balanced', blurb: 'A plan for the morning, freedom after.' },
  { id: 'packed', emoji: '⚡', label: 'Packed', blurb: 'Sunrise to midnight — see it all.' },
];

const VIBE_BY_ID = new Map(VIBES.map((v) => [v.id, v]));

export function vibeFor(id: TravelVibeId): VibeOption | undefined {
  return VIBE_BY_ID.get(id);
}

export function paceFor(id: TravelPace): PaceOption {
  return PACES.find((p) => p.id === id) ?? PACES[1];
}

/** Keeps only known, unique vibes (max 3) — used when reading stored profiles. */
export function sanitizeVibes(raw: unknown): TravelVibeId[] {
  if (!Array.isArray(raw)) return [];
  const out: TravelVibeId[] = [];
  for (const v of raw) {
    if (VIBE_BY_ID.has(v as TravelVibeId) && !out.includes(v as TravelVibeId)) out.push(v as TravelVibeId);
    if (out.length === MAX_VIBES) break;
  }
  return out;
}

export function sanitizePace(raw: unknown): TravelPace {
  return PACES.some((p) => p.id === raw) ? (raw as TravelPace) : 'balanced';
}

/**
 * Toggle with the max-3 rule. Returns the same array (no change) when adding would exceed
 * the limit, so the UI can explain why instead of silently dropping a pick.
 */
export function toggleVibe(current: TravelVibeId[], id: TravelVibeId): TravelVibeId[] {
  if (current.includes(id)) return current.filter((v) => v !== id);
  if (current.length >= MAX_VIBES) return current;
  return [...current, id];
}
