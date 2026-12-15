import { create } from 'zustand';

import { appPrefs } from '@/services/appPrefs';

interface AppState {
  /** null until read from storage. */
  onboardingSeen: boolean | null;
  hydrate: () => Promise<void>;
  completeOnboarding: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  onboardingSeen: null,
  hydrate: async () => {
    set({ onboardingSeen: await appPrefs.hasSeenOnboarding() });
  },
  completeOnboarding: () => {
    set({ onboardingSeen: true });
    void appPrefs.markOnboardingSeen();
  },
}));
