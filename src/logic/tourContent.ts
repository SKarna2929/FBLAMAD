import type { TipSet } from '@/logic/tour';

/** Every tip set the guided tour can run, with its copy. */
export const TIP_SETS: TipSet[] = [
  {
    id: 'trips',
    covers: [],
    steps: [{ target: 'trips.newTrip', title: 'Start a trip', body: 'Pick a place and dates, then invite your crew.', demo: 'destination' }],
  },
];

export function tipSet(id: string): TipSet | undefined {
  return TIP_SETS.find((s) => s.id === id);
}
