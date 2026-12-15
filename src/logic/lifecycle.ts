import type { Trip, TripStage } from '@/models';
import { diffDays } from './dates';

/**
 * Lifecycle: one trip object that morphs Dream → Plan → Go → Remember.
 * The stage is COMPUTED, never stored (except an organizer override), so it can never drift
 * out of sync with the calendar on two different phones.
 */
export function deriveStage(
  trip: Pick<Trip, 'startDate' | 'endDate' | 'stageOverride' | 'deckClosedAt'>,
  todayIso: string,
  confirmedItemCount: number,
): TripStage {
  if (trip.stageOverride === 'remember' || todayIso > trip.endDate) return 'remember';
  if (todayIso >= trip.startDate) return 'go';
  if (trip.deckClosedAt != null || confirmedItemCount > 0 || trip.stageOverride === 'plan') return 'plan';
  return 'dream';
}

export type TripFilter = 'all' | 'upcoming' | 'ongoing' | 'past';

export const TRIP_FILTERS: { id: TripFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'ongoing', label: 'Ongoing' },
  { id: 'past', label: 'Past' },
];

export function matchesFilter(stage: TripStage, filter: TripFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'upcoming':
      return stage === 'dream' || stage === 'plan';
    case 'ongoing':
      return stage === 'go';
    case 'past':
      return stage === 'remember';
  }
}

export interface StageInfo {
  label: string;
  /** The filter chip this stage lives under (status pill text). */
  status: 'Upcoming' | 'Ongoing' | 'Past';
  icon: 'sparkles-outline' | 'map-outline' | 'walk-outline' | 'images-outline';
  statusIcon: 'time-outline' | 'walk-outline' | 'checkmark-done-outline';
  blurb: string;
}

export const STAGES: Record<TripStage, StageInfo> = {
  dream: {
    label: 'Dream',
    status: 'Upcoming',
    icon: 'sparkles-outline',
    statusIcon: 'time-outline',
    blurb: 'Swipe the deck and set a private budget.',
  },
  plan: {
    label: 'Plan',
    status: 'Upcoming',
    icon: 'map-outline',
    statusIcon: 'time-outline',
    blurb: 'Schedule the matches and settle open decisions.',
  },
  go: {
    label: 'Go',
    status: 'Ongoing',
    icon: 'walk-outline',
    statusIcon: 'walk-outline',
    blurb: 'Follow today’s plan, log expenses, post memories.',
  },
  remember: {
    label: 'Remember',
    status: 'Past',
    icon: 'images-outline',
    statusIcon: 'checkmark-done-outline',
    blurb: 'Relive the story board and settle up.',
  },
};

export const STAGE_ORDER: TripStage[] = ['dream', 'plan', 'go', 'remember'];

/** Sort trips for the home list: ongoing first, then soonest upcoming, then most recent past. */
export function compareTripsForHome(
  a: { stage: TripStage; trip: Pick<Trip, 'startDate' | 'endDate'> },
  b: { stage: TripStage; trip: Pick<Trip, 'startDate' | 'endDate'> },
): number {
  const rank = (s: TripStage) => (s === 'go' ? 0 : s === 'remember' ? 2 : 1);
  const r = rank(a.stage) - rank(b.stage);
  if (r !== 0) return r;
  if (a.stage === 'remember') return b.trip.endDate.localeCompare(a.trip.endDate);
  return a.trip.startDate.localeCompare(b.trip.startDate);
}

export function tripLengthDays(trip: Pick<Trip, 'startDate' | 'endDate'>): number {
  return diffDays(trip.startDate, trip.endDate) + 1;
}

/** "Day 2 of 6" during Go, otherwise null. */
export function tripDayNumber(trip: Pick<Trip, 'startDate' | 'endDate'>, todayIso: string): number | null {
  if (todayIso < trip.startDate || todayIso > trip.endDate) return null;
  return diffDays(trip.startDate, todayIso) + 1;
}
