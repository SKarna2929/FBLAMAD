import type { Member, Trip } from '@/models';
import { buildSeed, SAMPLE_TRIP_IDS } from '@/demo/seed';
import { paths } from '@/data/paths';
import { getStore } from '@/data/session';
import { useSettingsStore } from '@/stores/settingsStore';
import { me } from './me';

/**
 * Sample trips — one per lifecycle stage — for demos and first-time exploring. If another demo
 * traveler on this phone already loaded them, you simply join those trips.
 */
const SAMPLE_IDS = Object.values(SAMPLE_TRIP_IDS) as string[];

export function hasSampleTrips(): boolean {
  const uid = me().uid;
  return SAMPLE_IDS.some((id) => getStore().get<Trip>(paths.trip(id))?.memberUids.includes(uid));
}

export function loadSampleTrips(now = Date.now()): void {
  const store = getStore();
  const user = me();
  const rows = buildSeed(user, now);
  const joinOnly = new Set(SAMPLE_IDS.filter((id) => store.get(paths.trip(id))));

  store.batch(() => {
    for (const row of rows) {
      const tripId = SAMPLE_IDS.find((id) => row.path === paths.trip(id) || row.path.startsWith(`${paths.trip(id)}/`));
      if (tripId && joinOnly.has(tripId)) continue;
      if (row.path.startsWith('invites/') && store.get(row.path)) continue;
      store.set(row.path, row.data);
    }
    for (const id of joinOnly) {
      const trip = store.get<Trip>(paths.trip(id))!;
      if (trip.memberUids.includes(user.uid)) continue;
      store.set<Member>(paths.doc(id, 'members', user.uid), {
        id: user.uid,
        uid: user.uid,
        displayName: user.displayName,
        avatar: user.avatar,
        role: 'traveler',
        status: 'active',
        joinedAt: now,
        updatedAt: now,
      });
      store.update<Trip>(paths.trip(id), { memberUids: [...trip.memberUids, user.uid] }, now);
    }
  });
  useSettingsStore.getState().setCurrentTrip(SAMPLE_TRIP_IDS.go);
}

/** Wipes the sample trips (for everyone on this phone) and seeds them fresh — resets every demo timer. */
export function resetSampleTrips(now = Date.now()): void {
  const store = getStore();
  store.batch(() => {
    for (const id of SAMPLE_IDS) {
      const trip = store.get<Trip>(paths.trip(id));
      if (trip) store.remove(paths.invite(trip.inviteCode));
      store.removeTree(paths.trip(id));
    }
  });
  loadSampleTrips(now);
}
