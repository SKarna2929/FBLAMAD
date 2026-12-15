import { Platform, TextStyle } from 'react-native';

/**
 * Two families, both SIL Open Font License:
 *   Instrument Serif   — the display face. A narrow, editorial serif (with an italic for accent
 *                         words); used for the big moments only (screen titles, trip names, totals).
 *   Plus Jakarta Sans   — the text face. Open, even and very legible at small sizes; used for
 *                         everything you actually read or tap.
 */
export const fontFamilies = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

const monoFamily = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

type Family = keyof typeof fontFamilies;

/**
 * The type scale. Screens pick a role from here — they never set a raw font size.
 *
 * Sizes are chosen to be easy to read first: body text is 16 pt with 1.5× line spacing, and nothing
 * in the app is smaller than 12 pt. Display roles tighten their tracking as they grow.
 *
 * Everything here also grows with the phone's own text-size setting (React Native scales every
 * Text by it), and with the app's Text size setting on top (see theme.ts). Containers that hold
 * text use minHeight, never a fixed height, so larger text wraps instead of being cut off.
 *
 * Custom fonts register one family per weight, so styles set `fontFamily` instead of
 * `fontWeight`. If fonts fail to load we fall back to system weights rather than
 * referencing unregistered families (which errors on iOS).
 */
function buildScale(customFonts: boolean) {
  const f = (family: Family, weight: TextStyle['fontWeight']): TextStyle =>
    customFonts ? { fontFamily: fontFamilies[family] } : { fontWeight: weight };

  return {
    /** Display face — one per screen at most. */
    // The serif has one weight and runs small for its size, so display roles sit a step larger.
    hero: { ...f('display', '700'), fontSize: 46, lineHeight: 50, letterSpacing: -0.8 },
    display: { ...f('display', '700'), fontSize: 40, lineHeight: 44, letterSpacing: -0.6 },
    h1: { ...f('display', '700'), fontSize: 31, lineHeight: 36, letterSpacing: -0.4 },
    h2: { ...f('display', '600'), fontSize: 25, lineHeight: 30, letterSpacing: -0.2 },
    /** Text face from here down. */
    h3: { ...f('semibold', '600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
    body: { ...f('regular', '400'), fontSize: 16, lineHeight: 24 },
    bodySm: { ...f('regular', '400'), fontSize: 15, lineHeight: 22 },
    caption: { ...f('medium', '500'), fontSize: 13, lineHeight: 18 },
    /** The smallest size the app sets: chart axes, badge counts, photo credits. Never below 12. */
    micro: { ...f('medium', '500'), fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
    label: { ...f('medium', '500'), fontSize: 15, lineHeight: 20 },
    /** Small quiet label above a title ("Brazil", "Day 1", "Morning"). */
    overline: { ...f('medium', '500'), fontSize: 14, lineHeight: 20, letterSpacing: 0 },
    button: { ...f('semibold', '600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
    mono: { fontFamily: monoFamily, fontSize: 12, lineHeight: 16, letterSpacing: 1.2 },
  } satisfies Record<string, TextStyle>;
}

export type TypeScale = ReturnType<typeof buildScale>;

export const typeCustom: TypeScale = buildScale(true);
export const typeSystem: TypeScale = buildScale(false);

let customFontsReady = false;

/** Called once by App after `useFonts` settles, before any themed text renders. */
export function setCustomFontsReady(ready: boolean): void {
  customFontsReady = ready;
}

export function areCustomFontsReady(): boolean {
  return customFontsReady;
}

/**
 * The italic serif for accent words inside a display title ("Where to *next?*"). Use it on a
 * nested Text so the size comes from the title around it.
 */
export function accentItalic(): TextStyle {
  return customFontsReady ? { fontFamily: fontFamilies.displayItalic } : { fontStyle: 'italic' };
}
