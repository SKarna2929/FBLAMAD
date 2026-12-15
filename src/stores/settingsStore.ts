import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/**
 * Device preferences: appearance, and the accessibility settings in Profile → Display &
 * accessibility. Persisted in AsyncStorage; they stay on this phone.
 *
 * Accessibility is a set of separate switches people can mix — text size, bigger buttons,
 * stronger contrast, reduced motion, haptics — plus Easy mode, a one-tap preset that turns the
 * first four on together (the "multi-generational mode" of the product spec). Easy mode doesn't
 * overwrite the individual switches: turning it off puts things back exactly as they were.
 */
export type Appearance = 'system' | 'dark' | 'light';
export type TextSize = 'default' | 'large' | 'larger';

export interface AccessibilitySettings {
  /** Easy mode: larger text, bigger buttons, stronger contrast and calmer motion, all at once. */
  multiGen: boolean;
  textSize: TextSize;
  largeTargets: boolean;
  highContrast: boolean;
  reduceMotion: boolean;
  haptics: boolean;
}

interface SettingsState extends AccessibilitySettings {
  appearance: Appearance;
  /** The trip the Plan / Budget / Feed tabs are showing. */
  currentTripId: string | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setAppearance: (a: Appearance) => void;
  setMultiGen: (on: boolean) => void;
  setAccessibility: (patch: Partial<AccessibilitySettings>) => void;
  setCurrentTrip: (id: string | null) => void;
}

const KEY = 'twg_settings_v1';

/**
 * Bump this to send every device back to Light once. The app is designed light-first (white
 * canvas, black pills); a device left on Dark from an earlier build would otherwise never see it.
 * Dark stays available in Profile → Display & accessibility.
 */
const APPEARANCE_REV = 2;

const TEXT_SIZES: TextSize[] = ['default', 'large', 'larger'];

export const DEFAULT_ACCESSIBILITY: AccessibilitySettings = {
  multiGen: false,
  textSize: 'default',
  largeTargets: false,
  highContrast: false,
  reduceMotion: false,
  haptics: true,
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  appearance: 'light',
  ...DEFAULT_ACCESSIBILITY,
  currentTripId: null,
  hydrated: false,
  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as Partial<SettingsState> & { appearanceRev?: number }) : {};
      const current = parsed.appearanceRev === APPEARANCE_REV;
      set({
        appearance: current && (parsed.appearance === 'dark' || parsed.appearance === 'system') ? parsed.appearance : 'light',
        multiGen: parsed.multiGen === true,
        textSize: TEXT_SIZES.includes(parsed.textSize as TextSize) ? (parsed.textSize as TextSize) : 'default',
        largeTargets: parsed.largeTargets === true,
        highContrast: parsed.highContrast === true,
        reduceMotion: parsed.reduceMotion === true,
        haptics: parsed.haptics !== false,
        currentTripId: typeof parsed.currentTripId === 'string' ? parsed.currentTripId : null,
        hydrated: true,
      });
      if (!current) persist(get());
    } catch {
      set({ hydrated: true });
    }
  },
  setAppearance: (appearance) => {
    set({ appearance });
    persist(get());
  },
  setMultiGen: (multiGen) => {
    set({ multiGen });
    persist(get());
  },
  setAccessibility: (patch) => {
    set(patch);
    persist(get());
  },
  setCurrentTrip: (currentTripId) => {
    if (get().currentTripId === currentTripId) return;
    set({ currentTripId });
    persist(get());
  },
}));

function persist(s: SettingsState): void {
  const { appearance, multiGen, textSize, largeTargets, highContrast, reduceMotion, haptics, currentTripId } = s;
  AsyncStorage.setItem(KEY, JSON.stringify({ appearance, multiGen, textSize, largeTargets, highContrast, reduceMotion, haptics, currentTripId, appearanceRev: APPEARANCE_REV })).catch(() => undefined);
}
