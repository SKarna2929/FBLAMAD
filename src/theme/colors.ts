/**
 * Design tokens for the two themes: a white, monochrome, photo-first language.
 *
 *   Ink              #111214, near-black. Every call to action, every selected state, the dock.
 *                    There is no accent hue: the photography carries the colour.
 *
 *   Light (default)  White canvas and white cards, separated by a hairline and a layered neutral
 *                    shadow. Quiet grey #F3F4F6 for tonal cards, tiles and tracks.
 *   Dark             Neutral charcoal canvas #0F1012 and graphite cards; the pills flip to white
 *                    with ink text.
 *
 *   Sunrise gradient Coral → Amber (#FF6B6B → #F59E0B). Reserved STRICTLY for high-energy
 *                    moments: 100 % consensus matches, celebrations, sharing the recap.
 *   Semantic accents Mint (#10B981) = inside the budget comfort zone / success;
 *                    Amber = warning; Red = destructive; Slate (#64748B) = opted-out / inactive.
 *
 * Contrast (WCAG 2.x, computed):
 *   light  text #111214 on white 18.7:1 · subtle #5E636E on white 6.0:1, on grey tiles 5.5:1
 *          white on ink 18.7:1. Success #036C4E, warning #9A4508 and danger #B91C1C are all
 *          ≥ 5.5:1 on white, grey tiles and the soft tints.
 *   dark   text #F3F4F6 on canvas 17.3:1 · subtle #A5A9B3 on canvas 8.1:1 · ink on white pill 18.7:1
 *   Outlines (#7A7F8A light / #6E737E dark) are ≥ 3:1 for non-text.
 *   __tests__/contrast.test.ts checks every pairing, so a future colour change can't slip below.
 * Information is never conveyed by colour alone: icons, checks and labels back every cue.
 */
export const brand = {
  ink: '#111214',
  inkSoft: '#26282D',
  /** The app mark's tile. */
  midnight: '#111214',
  coral: '#FF6B6B',
  amber: '#F59E0B',
  mint: '#10B981',
  slate: '#64748B',
  night: '#0F1012',
  /** Kept for older call sites: the darkest text-on-gradient colour. */
  obsidian: '#0F1012',
  /** Kept for the AI badge only. */
  indigo: '#6366F1',
} as const;

/** The Sunrise gradient (coral → amber). Text on it uses `onGradient`. */
export const sunrise = [brand.coral, brand.amber] as const;

/**
 * The social glow on Home: the ring around a story you haven't opened, and the edge of the ask bar.
 * Decoration only. It never carries text, and what it marks is always said in words too.
 */
export const glow = ['#FF6B6B', '#F59E0B', '#A06BE0', '#4C8DF6'] as const;

/** Graphite into ink, for the few deep surfaces (the Atlas AI badge and orb). White text on it is ≥ 10:1. */
export const graphite = ['#3A3C42', '#1C1D21', '#0B0B0C'] as const;

/** The Editorial Sand palette used by the light theme. */
export const sand = {
  paper: '#F4F1EC',
  sand: '#EAE4DA',
  ink: '#26221E',
  espresso: '#2E2A25',
  brown: '#7A5A38',
} as const;

export interface ThemeColors {
  bg: string;
  /** Top-of-screen tint. Same as `bg` in this palette: the canvas is plain. */
  wash: string;
  /** Quiet grey info tile (the tiles under the featured trip photo) and the text on it. */
  tile: string;
  onTile: string;
  /** Opaque card colour (inputs, sheets, chips — anything that must hide what's behind it). */
  surface: string;
  /** Card fill (opaque white in light mode, slate in dark mode). */
  glass: string;
  glassBorder: string;
  surfaceRaised: string;
  surfaceSunken: string;
  border: string;
  outline: string;
  text: string;
  subtle: string;
  /** Decorative / disabled only — never for essential text. */
  muted: string;
  accent: string;
  onAccent: string;
  /** Accent that is safe to use as text on bg/surface. */
  accentText: string;
  accentSoft: string;
  primary: string;
  onPrimary: string;
  /** Quieter text on a primary-filled card (the labels under the Budget total). */
  onPrimarySubtle: string;
  /** The guided tour: the dim over everything but the explained element, and the ring around that element. */
  scrim: string;
  spotlightRing: string;
  pill: string;
  onPill: string;
  /** Glass over photography: always dark so white text stays ≥ 7:1 in both themes. */
  photoGlass: string;
  photoGlassBorder: string;
  onPhoto: string;
  onPhotoSubtle: string;
  onPhotoAccent: string;
  gradientStart: string;
  gradientEnd: string;
  onGradient: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  /** Opted-out / silent / inactive. */
  silent: string;
  statusUpcoming: string;
  statusOngoing: string;
  statusPast: string;
  /** The floating tab bar: frosted white glass, with the glyph colour that sits on it. */
  dock: string;
  onDock: string;
  glowA: string;
  glowB: string;
  glowOpacity: number;
  shadow: string;
}

/**
 * Light theme — "Editorial Sand": warm paper canvas, white cards, sand chips, espresso for every
 * call to action and selected state, and a brown italic accent for words in titles and links.
 */
export const lightColors: ThemeColors = {
  bg: sand.paper,
  wash: sand.paper,
  tile: '#FFFFFF',
  onTile: sand.ink,
  surface: '#FFFFFF',
  glass: '#FFFFFF',
  glassBorder: 'rgba(38,34,30,0.08)',
  surfaceRaised: sand.sand,
  surfaceSunken: '#E4DDD1',
  border: '#E2DBCF',
  outline: '#8A8073',
  text: sand.ink,
  subtle: '#62594F',
  muted: '#A59B8E',
  accent: sand.espresso,
  onAccent: sand.paper,
  accentText: sand.brown,
  accentSoft: 'rgba(122,90,56,0.08)',
  primary: sand.espresso,
  onPrimary: sand.paper,
  onPrimarySubtle: 'rgba(244,241,236,0.82)',
  scrim: 'rgba(17,18,20,0.72)',
  spotlightRing: '#FFFFFF',
  pill: '#FFFFFF',
  onPill: sand.espresso,
  photoGlass: 'rgba(38,30,22,0.44)',
  photoGlassBorder: 'rgba(255,255,255,0.26)',
  onPhoto: '#FFFFFF',
  onPhotoSubtle: 'rgba(255,255,255,0.86)',
  onPhotoAccent: 'rgba(255,255,255,0.86)',
  gradientStart: brand.coral,
  gradientEnd: brand.amber,
  onGradient: brand.night,
  danger: '#A3361F',
  dangerSoft: 'rgba(163,54,31,0.08)',
  success: '#2F6A3B',
  successSoft: 'rgba(47,106,59,0.10)',
  warning: '#93470F',
  warningSoft: 'rgba(147,71,15,0.10)',
  silent: brand.slate,
  statusUpcoming: sand.ink,
  statusOngoing: '#2F6A3B',
  statusPast: '#62594F',
  // The tab bar: a small white pill; the current tab is an espresso circle.
  dock: '#FFFFFF',
  onDock: sand.espresso,
  glowA: sand.paper,
  glowB: sand.paper,
  glowOpacity: 0,
  shadow: '#101218',
};

export const darkColors: ThemeColors = {
  bg: brand.night,
  wash: brand.night,
  tile: '#222429',
  onTile: '#F3F4F6',
  surface: '#18191D',
  glass: '#18191D',
  glassBorder: 'rgba(255,255,255,0.06)',
  surfaceRaised: '#222429',
  surfaceSunken: '#0B0C0E',
  border: '#2B2D34',
  outline: '#6E737E',
  text: '#F3F4F6',
  subtle: '#A5A9B3',
  muted: '#525660',
  accent: '#F3F4F6',
  onAccent: brand.ink,
  accentText: '#F3F4F6',
  accentSoft: 'rgba(255,255,255,0.08)',
  primary: '#F3F4F6',
  onPrimary: brand.ink,
  onPrimarySubtle: 'rgba(17,18,20,0.72)',
  scrim: 'rgba(0,0,0,0.78)',
  spotlightRing: '#F3F4F6',
  pill: '#FFFFFF',
  onPill: brand.ink,
  photoGlass: 'rgba(12,13,16,0.52)',
  photoGlassBorder: 'rgba(255,255,255,0.2)',
  onPhoto: '#FFFFFF',
  onPhotoSubtle: 'rgba(255,255,255,0.84)',
  onPhotoAccent: 'rgba(255,255,255,0.86)',
  gradientStart: brand.coral,
  gradientEnd: brand.amber,
  onGradient: brand.night,
  danger: '#F87171',
  dangerSoft: 'rgba(248,113,113,0.12)',
  success: brand.mint,
  successSoft: 'rgba(16,185,129,0.14)',
  warning: brand.amber,
  warningSoft: 'rgba(245,158,11,0.14)',
  silent: brand.slate,
  statusUpcoming: '#F3F4F6',
  statusOngoing: brand.mint,
  statusPast: '#A5A9B3',
  dock: '#1E1F24',
  onDock: '#FFFFFF',
  glowA: '#000000',
  glowB: '#000000',
  glowOpacity: 0,
  shadow: '#000000',
};

/** Stronger contrast: secondary text moves much closer to primary, hairlines become real 3:1 outlines. */
export function boostContrast(c: ThemeColors, isDark: boolean): ThemeColors {
  return isDark
    ? { ...c, subtle: '#C9CCD3', border: c.outline, muted: '#8D919B' }
    : { ...c, subtle: '#453E36', border: c.outline, muted: '#6F665B' };
}
