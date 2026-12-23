import { useMemo } from 'react';

import { useCollection, useNow } from '@/data/hooks';
import { paths } from '@/data/paths';
import { useDataStore } from '@/data/session';
import { Activity, activityFeed, hideBlocked, StoryPerson, storyPeople, TripBundle, unseenCount } from '@/logic/homeFeed';
import type { BlockedPerson, Expense, Member, Message, StoryItem } from '@/models';
import { useHomeStore } from '@/stores/homeStore';
import { TripSummary, useMyTrips, useMyUid, useStoreVersion } from './useTrips';

const NONE: string[] = [];

export interface HomeFeed {
  trips: TripSummary[];
  /** Each trip with everything its crew added, by trip id. People I've blocked are already left out. */
  bundles: Map<string, TripBundle>;
  people: StoryPerson[];
  activity: Activity[];
  /** How many of those arrived since I last opened the bell. */
  unseen: number;
  uid: string;
  now: number;
}

/** Everything on Home, worked out live from the documents of the trips I'm on. */
export function useHomeFeed(): HomeFeed {
  const uid = useMyUid() ?? '';
  const store = useDataStore((s) => s.store);
  const version = useStoreVersion();
  const trips = useMyTrips();
  const now = useNow(60_000);
  const blockedDocs = useCollection<BlockedPerson>(uid ? paths.blocks(uid) : null);
  const blocked = useMemo(() => blockedDocs.map((b) => b.id), [blockedDocs]);
  const seenStories = useHomeStore((s) => s.seenStories[uid]) ?? NONE;
  const seenAt = useHomeStore((s) => s.activitySeenAt[uid]) ?? 0;

  const bundles = useMemo(() => {
    void version;
    if (!store) return new Map<string, TripBundle>();
    const all = trips.map(
      ({ trip }): TripBundle => ({
        trip,
        members: store.list<Member>(paths.coll(trip.id, 'members')),
        messages: store.list<Message>(paths.coll(trip.id, 'messages')),
        posts: store.list<StoryItem>(paths.coll(trip.id, 'posts')),
        expenses: store.list<Expense>(paths.coll(trip.id, 'expenses')),
      }),
    );
    return new Map(hideBlocked(all, blocked).map((b) => [b.trip.id, b]));
  }, [store, trips, version, blocked]);

  const people = useMemo(() => storyPeople([...bundles.values()], uid, new Set(seenStories), now, blocked), [bundles, uid, seenStories, now, blocked]);
  const activity = useMemo(() => activityFeed([...bundles.values()], uid, now), [bundles, uid, now]);
  return { trips, bundles, people, activity, unseen: unseenCount(activity, seenAt), uid, now };
}
