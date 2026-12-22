import { relativeDays, todayIso } from '@/logic/dates';
import { tripDayNumber, tripLengthDays } from '@/logic/lifecycle';
import type { TripSummary } from '@/viewmodels/useTrips';

/** "Day 2 of 6", "Starts in 10 days", "Ended 3 days ago". */
export function tripWhen(summary: TripSummary, today = todayIso()): string {
  const { trip, stage } = summary;
  const dayN = tripDayNumber(trip, today);
  if (stage === 'go' && dayN) return `Day ${dayN} of ${tripLengthDays(trip)}`;
  if (stage === 'remember') return `Ended ${relativeDays(today, trip.endDate)}`;
  return `Starts ${relativeDays(today, trip.startDate)}`;
}

/** The dark fade under text on a photo: deep enough that white text reads at 4.5:1 or better. */
export const PHOTO_SCRIM = ['rgba(20,15,10,0)', 'rgba(20,15,10,0.5)', 'rgba(20,15,10,0.88)'] as const;
