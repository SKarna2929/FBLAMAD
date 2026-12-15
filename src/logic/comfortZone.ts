import type { ComfortTier, ComfortZone } from '@/models';

/**
 * Quiet Budget (product spec §4.2).
 *
 * Each traveler sets a PRIVATE daily cap. It never leaves their phone (SecureStore). The phone
 * only publishes which TIER the cap falls in, and the shared document keeps nothing but the
 * minimum tier, an epoch, and a count:
 *
 *     { minTier, epoch, publishedCount }     ← no uid, no amount, no per-person tier
 *
 * So the group learns "everyone is comfortable up to $$ ($100/day)" without anyone having to say
 * "that's too expensive for me" out loud. (In a two-person trip the minimum necessarily reveals
 * the lower tier — the UI says so.)
 */

export interface TierInfo {
  tier: ComfortTier;
  symbol: string;
  /** Inclusive upper bound per person per day, or null for the open-ended top tier. */
  maxCents: number | null;
  label: string;
}

export const TIERS: Record<ComfortTier, TierInfo> = {
  1: { tier: 1, symbol: '$', maxCents: 5_000, label: 'up to $50/day' },
  2: { tier: 2, symbol: '$$', maxCents: 10_000, label: 'up to $100/day' },
  3: { tier: 3, symbol: '$$$', maxCents: 20_000, label: 'up to $200/day' },
  4: { tier: 4, symbol: '$$$$', maxCents: null, label: 'over $200/day' },
};

export const MAX_DAILY_CAP_CENTS = 500_000;

export function tierFor(dailyCapCents: number): ComfortTier {
  if (dailyCapCents <= 5_000) return 1;
  if (dailyCapCents <= 10_000) return 2;
  if (dailyCapCents <= 20_000) return 3;
  return 4;
}

export function emptyZone(now: number): ComfortZone {
  return { id: 'comfort', minTier: 4, epoch: 1, publishedCount: 0, updatedAt: now };
}

/**
 * Folds one traveler's tier into the shared zone. `alreadyPublishedEpoch` is remembered on the
 * device so a traveler is only counted once per epoch. Returns null when nothing changes.
 *
 * Note: lowering your cap within an epoch lowers the minimum; raising it cannot raise the
 * minimum back up (a minimum can't "forget" one input) — the organizer refreshes the epoch.
 */
export function publishTier(zone: ComfortZone, tier: ComfortTier, alreadyPublishedEpoch: number, now: number): ComfortZone | null {
  const first = alreadyPublishedEpoch < zone.epoch;
  const minTier = Math.min(zone.minTier, tier) as ComfortTier;
  if (!first && minTier === zone.minTier) return null;
  return {
    ...zone,
    minTier,
    publishedCount: zone.publishedCount + (first ? 1 : 0),
    updatedAt: now,
  };
}

/** Organizer "refresh": everyone republishes on their next visit. */
export function refreshZone(zone: ComfortZone, now: number): ComfortZone {
  return { ...zone, minTier: 4, epoch: zone.epoch + 1, publishedCount: 0, updatedAt: now };
}

export function describeZone(zone: ComfortZone | null | undefined, memberCount: number): string {
  if (!zone || zone.publishedCount === 0) return `No budgets set yet · 0 of ${memberCount}`;
  const t = TIERS[zone.minTier];
  return `${t.symbol} · ${t.label} · ${zone.publishedCount} of ${memberCount} set a budget`;
}

export type StretchLevel = 'fits' | 'stretches' | 'overYourCap';

/**
 * Does a day's per-person total stay inside the group's comfort zone?
 * `myCapCents` is only known on this device, so "over your cap" is a badge only you can see.
 */
export function stretchLevel(perPersonDayCents: number, zone: ComfortZone | null | undefined, myCapCents?: number | null): StretchLevel {
  if (myCapCents != null && perPersonDayCents > myCapCents) return 'overYourCap';
  if (!zone || zone.publishedCount === 0) return 'fits';
  const max = TIERS[zone.minTier].maxCents;
  return max != null && perPersonDayCents > max ? 'stretches' : 'fits';
}

/** Headroom left in the zone for a day, or null when the zone is open-ended / unset. */
export function headroomCents(perPersonDayCents: number, zone: ComfortZone | null | undefined): number | null {
  if (!zone || zone.publishedCount === 0) return null;
  const max = TIERS[zone.minTier].maxCents;
  return max == null ? null : max - perPersonDayCents;
}
