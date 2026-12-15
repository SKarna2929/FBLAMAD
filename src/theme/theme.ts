import { TextStyle, useColorScheme } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { AccessibilitySettings, TextSize, useSettingsStore } from '@/stores/settingsStore';
import { boostContrast, darkColors, lightColors, ThemeColors } from './colors';
import { radii, spacing } from './spacing';
import { areCustomFontsReady, TypeScale, typeCustom, typeSystem } from './typography';

export { boostContrast };

/**
 * Elevation. Each level stacks a tight contact shadow under a wide ambient one, so surfaces look
 * lifted off the white canvas. Light-mode shadows are a soft neutral, never heavy black.
 */
export interface Shadows {
  /** Resting cards and inputs. */
  soft: string;
  /** Hero cards, photo cards, sheets. */
  card: string;
  /** Anything floating above content: the dock, round buttons on photos. */
  float: string;
  /** Under the ink call to action: a slightly deeper shadow, so the black pill sits proud of the page. */
  glow: string;
}

export interface Theme {
  colors: ThemeColors;
  spacing: typeof spacing;
  radii: typeof radii;
  type: TypeScale;
  shadows: Shadows;
  isDark: boolean;
  /**
   * Stronger contrast is on (Stronger contrast, or Easy mode): secondary text gets darker, every
   * card and control gets a 3:1 outline, and icon-only controls show their names.
   */
  highContrast: boolean;
  /** Easy mode is on (all of the accessibility settings at once). */
  easyMode: boolean;
  /** Minimum interactive size in points: 48, or 56 with Bigger buttons / Easy mode. */
  touch: number;
  /** How much larger than standard the app's text is (1, 1.15, 1.25 or 1.3). */
  textScale: number;
}

const darkShadows: Shadows = {
  soft: '0px 1px 2px rgba(0, 0, 0, 0.24), 0px 8px 24px rgba(0, 0, 0, 0.28)',
  card: '0px 2px 4px rgba(0, 0, 0, 0.3), 0px 16px 40px rgba(0, 0, 0, 0.45)',
  float: '0px 4px 8px rgba(0, 0, 0, 0.32), 0px 16px 40px rgba(0, 0, 0, 0.55)',
  glow: '0px 2px 6px rgba(0, 0, 0, 0.3), 0px 12px 28px rgba(0, 0, 0, 0.4)',
};

const lightShadows: Shadows = {
  soft: '0px 1px 2px rgba(60, 45, 30, 0.04), 0px 6px 18px rgba(60, 45, 30, 0.04)',
  card: '0px 2px 6px rgba(60, 45, 30, 0.06), 0px 18px 40px rgba(60, 45, 30, 0.08)',
  float: '0px 2px 6px rgba(60, 45, 30, 0.08), 0px 14px 32px rgba(60, 45, 30, 0.14)',
  // Buttons sit flat in the editorial style; the colour carries them.
  glow: '0px 0px 0px rgba(0, 0, 0, 0)',
};

/** Easy mode's text size (kept as the product spec's "×1.25" multi-generational scale). */
export const MULTIGEN_SCALE = 1.25;
export const TEXT_SCALES: Record<TextSize, number> = { default: 1, large: 1.15, larger: 1.3 };
export const LARGE_TOUCH = 56;

/** Scales every text style (size and line height) by `factor`. */
export function scaleType(scale: TypeScale, factor: number): TypeScale {
  if (factor === 1) return scale;
  const out = {} as Record<string, TextStyle>;
  for (const [k, v] of Object.entries(scale) as [string, TextStyle][]) {
    out[k] = {
      ...v,
      fontSize: v.fontSize != null ? Math.round(v.fontSize * factor) : undefined,
      lineHeight: v.lineHeight != null ? Math.round(v.lineHeight * factor) : undefined,
    };
  }
  return out as TypeScale;
}

/** The effective accessibility choices: Easy mode switches on everything except haptics. */
export function effectiveAccessibility(s: AccessibilitySettings): { textScale: number; largeTargets: boolean; highContrast: boolean; reduceMotion: boolean } {
  return {
    textScale: Math.max(TEXT_SCALES[s.textSize] ?? 1, s.multiGen ? MULTIGEN_SCALE : 1),
    largeTargets: s.multiGen || s.largeTargets,
    highContrast: s.multiGen || s.highContrast,
    reduceMotion: s.multiGen || s.reduceMotion,
  };
}

function build(isDark: boolean, customFonts: boolean, easyMode: boolean, textScale: number, largeTargets: boolean, highContrast: boolean): Theme {
  const base = customFonts ? typeCustom : typeSystem;
  const colors = isDark ? darkColors : lightColors;
  return {
    colors: highContrast ? boostContrast(colors, isDark) : colors,
    spacing,
    radii,
    type: scaleType(base, textScale),
    shadows: isDark ? darkShadows : lightShadows,
    isDark,
    highContrast,
    easyMode,
    touch: largeTargets ? LARGE_TOUCH : spacing.touchTarget,
    textScale,
  };
}

const cache = new Map<string, Theme>();

/** Light unless the user picked Dark, or picked System and the OS is dark. */
export function useIsDark(): boolean {
  const scheme = useColorScheme();
  const appearance = useSettingsStore((s) => s.appearance);
  if (appearance === 'dark') return true;
  if (appearance === 'light') return false;
  return scheme === 'dark';
}

/**
 * App-wide theme hook. Returns a stable object per combination of settings so memoized children
 * don't re-render needlessly.
 */
export function useTheme(): Theme {
  const isDark = useIsDark();
  const multiGen = useSettingsStore((s) => s.multiGen);
  const textSize = useSettingsStore((s) => s.textSize);
  const largeTargetsSetting = useSettingsStore((s) => s.largeTargets);
  const highContrastSetting = useSettingsStore((s) => s.highContrast);
  const { textScale, largeTargets, highContrast } = effectiveAccessibility({ multiGen, textSize, largeTargets: largeTargetsSetting, highContrast: highContrastSetting, reduceMotion: false, haptics: true });
  const custom = areCustomFontsReady();
  const key = `${isDark}|${custom}|${multiGen}|${textScale}|${largeTargets}|${highContrast}`;
  let t = cache.get(key);
  if (!t) {
    t = build(isDark, custom, multiGen, textScale, largeTargets, highContrast);
    cache.set(key, t);
  }
  return t;
}

/** True when motion should be calm: the phone's Reduce Motion, the app's Reduce motion, or Easy mode. */
export function useCalmMotion(): boolean {
  const system = useReducedMotion();
  const app = useSettingsStore((s) => s.reduceMotion || s.multiGen);
  return system || app;
}
