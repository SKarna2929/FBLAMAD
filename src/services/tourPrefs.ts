import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseTourState, TourState } from '@/logic/tour';

/** Where the guided tour remembers, per account and per phone, which tips someone has seen. */
interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

let storage: KeyValue = AsyncStorage;
export const tourKey = (uid: string) => `tour_v1:${uid}`;

export const tourPrefs = {
  async load(uid: string): Promise<TourState> {
    try {
      return parseTourState(await storage.getItem(tourKey(uid)));
    } catch {
      return parseTourState(null);
    }
  },
  async save(uid: string, state: TourState): Promise<void> {
    try {
      await storage.setItem(tourKey(uid), JSON.stringify(state));
    } catch {
      // Not fatal: at worst a tip shows once more.
    }
  },
  /** Tests swap in an in-memory store. */
  setStorage(adapter: KeyValue): void {
    storage = adapter;
  },
};
