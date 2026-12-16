import { create } from 'zustand';

import { EMPTY_TOUR, isDue, markSeen, showAllAgain, skipAll, TourState } from '@/logic/tour';
import { tourPrefs } from '@/services/tourPrefs';

/**
 * The guided tour's live state: whose tips these are, what they've seen, which tip set is on screen
 * and which step it's on. One set runs at a time, never over a sheet or modal (`block`), and the intro
 * runs only when sign-up asked for it (`queueIntro`), never after a plain log-in.
 */
interface TourStore {
  uid: string | null;
  loaded: boolean;
  state: TourState;
  /** The account a just-finished sign-up queued the intro for. */
  introFor: string | null;
  introPending: boolean;
  active: { setId: string; index: number } | null;
  blockers: number;
  hydrate: (uid: string | null) => Promise<void>;
  queueIntro: (uid?: string) => void;
  start: (setId: string) => boolean;
  next: (stepCount: number) => void;
  back: () => void;
  finish: () => void;
  skip: () => void;
  /** Stops a set whose screen was left mid-way, without marking it seen. */
  interrupt: (setId: string) => void;
  skipAll: () => void;
  showAllAgain: () => void;
  replayIntro: () => void;
  block: () => () => void;
}

export const canStart = (s: Pick<TourStore, 'loaded' | 'active' | 'blockers'>): boolean => s.loaded && !s.active && s.blockers === 0;

export const useTourStore = create<TourStore>((set, get) => {
  const persist = (state: TourState) => {
    const { uid } = get();
    set({ state });
    if (uid) void tourPrefs.save(uid, state);
  };

  return {
    uid: null,
    loaded: false,
    state: EMPTY_TOUR,
    introFor: null,
    introPending: false,
    active: null,
    blockers: 0,

    hydrate: async (uid) => {
      const { introFor } = get();
      set({ uid, loaded: false, state: EMPTY_TOUR, active: null, introPending: !!uid && introFor === uid });
      if (!uid) return;
      const state = await tourPrefs.load(uid);
      if (get().uid === uid) set({ state, loaded: true });
    },

    queueIntro: (uid) => {
      const who = uid ?? get().uid;
      set({ introFor: who, introPending: !!who && who === get().uid });
    },

    start: (setId) => {
      const s = get();
      if (!canStart(s)) return false;
      const due = setId === 'intro' ? s.introPending && !s.state.off : isDue(s.state, setId);
      if (!due) return false;
      set({ active: { setId, index: 0 } });
      return true;
    },

    next: (stepCount) => {
      const { active } = get();
      if (!active) return;
      if (active.index + 1 >= stepCount) get().finish();
      else set({ active: { ...active, index: active.index + 1 } });
    },

    back: () => {
      const { active } = get();
      if (active && active.index > 0) set({ active: { ...active, index: active.index - 1 } });
    },

    finish: () => {
      const { active, state } = get();
      if (!active) return;
      let nextState = markSeen(state, active.setId);
      if (active.setId === 'intro') {
        nextState = { ...nextState, introDone: true };
        set({ introPending: false, introFor: null });
      }
      set({ active: null });
      persist(nextState);
    },

    skip: () => get().finish(),

    interrupt: (setId) => {
      if (get().active?.setId === setId) set({ active: null });
    },

    skipAll: () => {
      set({ active: null, introPending: false, introFor: null });
      persist(skipAll(get().state));
    },

    showAllAgain: () => persist(showAllAgain(get().state)),

    replayIntro: () => {
      const { state, uid } = get();
      set({ introPending: !!uid, introFor: uid });
      persist({ ...state, off: false, seen: state.seen.filter((id) => id !== 'intro') });
    },

    block: () => {
      set((s) => ({ blockers: s.blockers + 1 }));
      let released = false;
      return () => {
        if (released) return;
        released = true;
        set((s) => ({ blockers: Math.max(0, s.blockers - 1) }));
      };
    },
  };
});
