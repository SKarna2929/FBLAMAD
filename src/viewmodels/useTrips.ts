import { useCallback, useMemo, useSyncExternalStore } from 'react';

import type { ItineraryItem, Member, Trip, TripStage } from '@/models';
import { useCollection, useNow } from '@/data/hooks';
import { paths } from '@/data/paths';
import { useDataStore } from '@/data/session';
import { isoFromEpoch } from '@/logic/dates';
import { compareTripsForHome, deriveStage } from '@/logic/lifecycle';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * ViewModels (the "VM" in MVVM): hooks that combine live documents with the pure logic in
 * src/logic and hand screens exactly what they render. Screens never touch the store directly.
 */

/** Bumps whenever ANY document changes — for derived views that span many collections. */
export function useStoreVersion(): number {
  const store = useDataStore((s) => s.store);
  const subscribe = useCallback((cb: () => void) => (store ? store.subscribeAll(cb) : () => undefined), [store]);
  const snapshot = useCallback(() => store?.version ?? -1, [store]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export interface TripSummary {
  trip: Trip;
  stage: TripStage;
  members: Member[];
}

export function useMyUid(): string | null {
  return useAuthStore((s) => s.user?.uid ?? null);
}

/** My trips, each with its derived lifecycle stage and active members, in home-screen order. */
export function useMyTrips(): TripSummary[] {
  const uid = useMyUid();
  const store = useDataStore((s) => s.store);
  const trips = useCollection<Trip>(paths.trips);
  const version = useStoreVersion();
  const now = useNow(60_000);
  const today = isoFromEpoch(now);

  return useMemo(() => {
    void version;
    if (!store || !uid) return [];
    return trips
      .filter((t) => t.memberUids.includes(uid))
      .map((trip) => {
        const items = store.list<ItineraryItem>(paths.coll(trip.id, 'items'));
        const confirmed = items.filter((i) => i.status === 'confirmed').length;
        const members = store.list<Member>(paths.coll(trip.id, 'members')).filter((m) => m.status === 'active' && trip.memberUids.includes(m.uid));
        return { trip, stage: deriveStage(trip, today, confirmed), members };
      })
      .sort(compareTripsForHome);
  }, [store, uid, trips, version, today]);
}

/** The trip shown on the Plan / Budget / Feed tabs: the chosen one, else the most relevant. */
export function useCurrentTrip(): TripSummary | null {
  const trips = useMyTrips();
  const chosen = useSettingsStore((s) => s.currentTripId);
  return useMemo(() => trips.find((t) => t.trip.id === chosen) ?? trips.find((t) => t.stage !== 'remember') ?? trips[0] ?? null, [trips, chosen]);
}
