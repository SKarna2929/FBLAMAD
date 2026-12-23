import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/**
 * The Budget cards' own settings. They stay on this phone: freezing is a pause you put on your own
 * spending (adding an expense asks you first), not something the crew sees.
 */
interface CardPrefs {
  /** `uid:tripId` of every card that's frozen. */
  frozen: string[];
  /** Show amounts on the Budget tab as dots until the card is held. */
  hideAmounts: boolean;
  /** Say so when an expense takes me close to, or over, my limit. */
  limitAlerts: boolean;
}

interface CardState extends CardPrefs {
  hydrate: () => Promise<void>;
  isFrozen: (uid: string, tripId: string) => boolean;
  setFrozen: (uid: string, tripId: string, on: boolean) => void;
  /** Account deletion: unfreezes and drops this account's cards. */
  forget: (uid: string) => Promise<void>;
  setHideAmounts: (on: boolean) => void;
  setLimitAlerts: (on: boolean) => void;
}

const KEY = 'twg_cards_v1';
const keyFor = (uid: string, tripId: string) => `${uid}:${tripId}`;

export const useCardStore = create<CardState>((set, get) => {
  const save = (patch: Partial<CardPrefs>) => {
    set(patch);
    const { frozen, hideAmounts, limitAlerts } = get();
    return AsyncStorage.setItem(KEY, JSON.stringify({ frozen, hideAmounts, limitAlerts })).catch(() => undefined);
  };
  return {
    frozen: [],
    hideAmounts: false,
    limitAlerts: true,
    hydrate: async () => {
      let saved: Partial<CardPrefs> = {};
      try {
        saved = (JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Partial<CardPrefs> | null) ?? {};
      } catch {
        // unreadable: start from the defaults
      }
      set({
        frozen: Array.isArray(saved.frozen) ? saved.frozen.filter((k) => typeof k === 'string') : [],
        hideAmounts: saved.hideAmounts === true,
        limitAlerts: saved.limitAlerts !== false,
      });
    },
    isFrozen: (uid, tripId) => get().frozen.includes(keyFor(uid, tripId)),
    setFrozen: (uid, tripId, on) => {
      const others = get().frozen.filter((k) => k !== keyFor(uid, tripId));
      void save({ frozen: on ? [...others, keyFor(uid, tripId)] : others });
    },
    forget: (uid) => save({ frozen: get().frozen.filter((k) => !k.startsWith(`${uid}:`)) }),
    setHideAmounts: (hideAmounts) => void save({ hideAmounts }),
    setLimitAlerts: (limitAlerts) => void save({ limitAlerts }),
  };
});
