import type { Trip, TripBurnPolicy } from '@/models';
import { addDays, diffDays } from './dates';

/**
 * Trip Burn: a trip's sensitive data deletes itself on a schedule the organizer chose.
 *   - location data (check-in places, photo places) after `locationAfterDays`
 *   - personal data (private needs, budget caps, local photo originals) after `personalAfterDays`
 *   - the Story Board itself is kept unless the group opts out
 * Server side an hourly database job deletes posts past `expireAtMs`
 * (supabase/migrations/…_trip_burn.sql); device side the app purges on launch. The Remember card shows a countdown instead of deleting silently.
 */

export const DEFAULT_BURN: TripBurnPolicy = { locationAfterDays: 7, personalAfterDays: 30, keepStoryBoard: true };

export const BURN_LIMITS = { min: 1, max: 365 };

export interface BurnSchedule {
  locationDay: string;
  personalDay: string;
}

export function burnSchedule(trip: Pick<Trip, 'endDate' | 'burn'>): BurnSchedule {
  return {
    locationDay: addDays(trip.endDate, trip.burn.locationAfterDays),
    personalDay: addDays(trip.endDate, trip.burn.personalAfterDays),
  };
}

export interface BurnStatus {
  locationDaysLeft: number;
  personalDaysLeft: number;
  locationBurned: boolean;
  personalBurned: boolean;
}

export function burnStatus(trip: Pick<Trip, 'endDate' | 'burn'>, todayIso: string): BurnStatus {
  const s = burnSchedule(trip);
  const locationDaysLeft = diffDays(todayIso, s.locationDay);
  const personalDaysLeft = diffDays(todayIso, s.personalDay);
  return {
    locationDaysLeft,
    personalDaysLeft,
    locationBurned: locationDaysLeft <= 0,
    personalBurned: personalDaysLeft <= 0,
  };
}

/** When a post may be deleted by the server (end of day `endDate + N`, UTC). */
export function postExpireAtMs(trip: Pick<Trip, 'endDate' | 'burn'>): number | null {
  if (trip.burn.keepStoryBoard) return null;
  const day = addDays(trip.endDate, trip.burn.personalAfterDays);
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 23, 59, 59);
}

export function validateBurnPolicy(p: TripBurnPolicy): string | null {
  const ok = (n: number) => Number.isInteger(n) && n >= BURN_LIMITS.min && n <= BURN_LIMITS.max;
  if (!ok(p.locationAfterDays) || !ok(p.personalAfterDays)) return `Pick between ${BURN_LIMITS.min} and ${BURN_LIMITS.max} days.`;
  if (p.locationAfterDays > p.personalAfterDays) return 'Location data should burn before (or with) personal data.';
  return null;
}

export function burnCopy(status: BurnStatus): string {
  if (status.locationBurned && status.personalBurned) return 'Location and personal data have been deleted.';
  if (status.locationBurned) return `Location data deleted · personal data deletes in ${status.personalDaysLeft} days`;
  return `Location data deletes in ${status.locationDaysLeft} ${status.locationDaysLeft === 1 ? 'day' : 'days'}`;
}
