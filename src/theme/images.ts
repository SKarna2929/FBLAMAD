import type { CoverKey } from '@/models';

/**
 * Original AI-generated travel photography bundled with the app (see docs/licenses.md).
 * No third-party photos are used, so there is nothing to attribute beyond our own credit.
 */
export const images = {
  homeHero: require('../../assets/images/home-hero.jpg'),
  plan: require('../../assets/images/onboarding-plan.jpg'),
  swipe: require('../../assets/images/onboarding-swipe.jpg'),
  budget: require('../../assets/images/onboarding-budget.jpg'),
  story: require('../../assets/images/onboarding-story.jpg'),
} as const;

/** Trip covers reuse the same five photos. */
export const covers: Record<CoverKey, number> = {
  kyoto: images.homeHero,
  amalfi: images.plan,
  cappadocia: images.swipe,
  rome: images.budget,
  maldives: images.story,
};

export const COVER_LABELS: Record<CoverKey, string> = {
  kyoto: 'Pagoda above Kyoto rooftops with cherry blossoms',
  amalfi: 'Pastel cliffside town on the Amalfi Coast at sunset',
  cappadocia: 'Hot-air balloons over the fairy chimneys of Cappadocia',
  rome: 'Candle-lit dinner table on a cobbled Roman street',
  maldives: 'Overwater bungalows in the Maldives at sunset',
};

/** A trip's cover: the chosen place's photo when there is one, otherwise a bundled photo (works offline). */
export function tripCover(trip: { coverKey: CoverKey; coverUrl?: string | null }): number | { uri: string } {
  return trip.coverUrl ? { uri: trip.coverUrl } : covers[trip.coverKey];
}

/** Stable bundled fallback for any destination name. */
export function fallbackCover(name: string): CoverKey {
  const keys = Object.keys(covers) as CoverKey[];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return keys[h % keys.length];
}
