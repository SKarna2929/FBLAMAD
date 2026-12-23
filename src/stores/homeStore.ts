import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** What each account on this phone has already looked at on Home. It never leaves the phone. */
interface HomeSeen {
  /** uid → ids of the stories they've opened. */
  seenStories: Record<string, string[]>;
  /** uid → when they last opened the activity list. */
  activitySeenAt: Record<string, number>;
}

interface HomeState extends HomeSeen {
  hydrate: () => Promise<void>;
  markStoriesSeen: (uid: string, postIds: string[]) => void;
  markActivitySeen: (uid: string, at: number) => void;
  /** Account deletion: drops what this account had seen. */
  forget: (uid: string) => Promise<void>;
}

const KEY = 'twg_home_v1';
/** Stories last a week, so older ids can be forgotten. */
const MAX_SEEN = 400;

const keep = <T>(v: unknown, ok: (x: unknown) => x is T): Record<string, T> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (Object.fromEntries(Object.entries(v).filter(([, x]) => ok(x))) as Record<string, T>) : {};
const isIds = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === 'string');
const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export const useHomeStore = create<HomeState>((set, get) => {
  const save = (patch: Partial<HomeSeen>) => {
    set(patch);
    const { seenStories, activitySeenAt } = get();
    return AsyncStorage.setItem(KEY, JSON.stringify({ seenStories, activitySeenAt })).catch(() => undefined);
  };
  return {
    seenStories: {},
    activitySeenAt: {},
    hydrate: async () => {
      let saved: Partial<Record<keyof HomeSeen, unknown>> = {};
      try {
        saved = (JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as typeof saved | null) ?? {};
      } catch {
        // unreadable: everything simply counts as new
      }
      set({ seenStories: keep(saved.seenStories, isIds), activitySeenAt: keep(saved.activitySeenAt, isTime) });
    },
    markStoriesSeen: (uid, postIds) => {
      const had = get().seenStories[uid] ?? [];
      const fresh = postIds.filter((id) => !had.includes(id));
      if (fresh.length === 0) return;
      void save({ seenStories: { ...get().seenStories, [uid]: [...had, ...fresh].slice(-MAX_SEEN) } });
    },
    markActivitySeen: (uid, at) => {
      if (at <= (get().activitySeenAt[uid] ?? 0)) return;
      void save({ activitySeenAt: { ...get().activitySeenAt, [uid]: at } });
    },
    forget: (uid) => {
      const { [uid]: _stories, ...seenStories } = get().seenStories;
      const { [uid]: _at, ...activitySeenAt } = get().activitySeenAt;
      return save({ seenStories, activitySeenAt });
    },
  };
});
