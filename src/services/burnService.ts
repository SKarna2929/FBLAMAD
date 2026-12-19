import type { StoryItem, Trip } from '@/models';
import { paths } from '@/data/paths';
import { getStore } from '@/data/session';
import { isoFromEpoch } from '@/logic/dates';
import { burnStatus } from '@/logic/tripBurn';
import { budgetCapService } from './budgetCapService';
import { me } from './me';
import { purgeNeedsFromTrip } from './needsService';

/**
 * Device side of Trip Burn (the server side is an hourly database job on posts.expireAtMs).
 * Runs at start-up and whenever the trip list is opened. Idempotent: running it twice purges
 * nothing new.
 *
 *   location burn → strip places/coordinates from posts I wrote (organizer: from every post)
 *   personal burn → delete my private budget cap, my published needs, and local photo originals
 */
export async function runTripBurn(now = Date.now()): Promise<number> {
  const store = getStore();
  const user = me();
  const today = isoFromEpoch(now);
  let purged = 0;
  const trips = store.list<Trip>(paths.trips).filter((t) => t.memberUids.includes(user.uid));

  for (const trip of trips) {
    const status = burnStatus(trip, today);
    if (!status.locationBurned && !status.personalBurned) continue;
    const posts = store.list<StoryItem>(paths.coll(trip.id, 'posts'));

    if (status.locationBurned) {
      store.batch(() => {
        for (const p of posts) {
          const mine = p.authorUid === user.uid || trip.organizerUid === user.uid;
          if (mine && (p.location || p.placeName)) {
            store.update<StoryItem>(paths.doc(trip.id, 'posts', p.id), { location: null, placeName: null });
            purged++;
          }
        }
      });
    }

    if (status.personalBurned) {
      await budgetCapService.purge(user.uid, trip.id);
      await purgeNeedsFromTrip(trip.id);
      store.batch(() => {
        for (const p of posts) {
          if (store.get(paths.local(`photos/${p.id}`))) {
            store.remove(paths.local(`photos/${p.id}`));
            purged++;
          }
        }
      });
    }
  }
  return purged;
}
