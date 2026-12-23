import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { parseSaved, SavedItem, toggleSaved } from '@/logic/saved';

/**
 * Stays and flights saved while comparing (the booking section's Saved tab). They stay on this
 * phone: saving is a personal shortlist, and only "Add to plan" shares a choice with the crew.
 */
const KEY = 'twg_saved_v1';

interface SavedState {
  items: SavedItem[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggle: (item: SavedItem) => void;
  clear: () => Promise<void>;
}

export const useSavedStore = create<SavedState>((set, get) => ({
  items: [],
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      set({ items: parseSaved(raw ? JSON.parse(raw) : []), hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
  clear: async () => {
    set({ items: [] });
    await AsyncStorage.removeItem(KEY);
  },
  toggle: (item) => {
    const items = toggleSaved(get().items, item);
    set({ items });
    void AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => undefined);
  },
}));
