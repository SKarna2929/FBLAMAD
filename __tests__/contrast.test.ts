import { boostContrast, darkColors, lightColors, ThemeColors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typeCustom } from '@/theme/typography';

/**
 * Readability guard. Every text colour is checked against every background it can sit on, in
 * light and dark, with and without Stronger contrast — WCAG 2.2 AA: 4.5:1 for text, 3:1 for
 * outlines. A colour change that makes anything harder to read fails here, not on someone's phone.
 */

function rgb(color: string): [number, number, number, number] {
  if (color.startsWith('#')) return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).concat(1) as [number, number, number, number];
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`Unreadable colour ${color}`);
  const [r, g, b, a = '1'] = m[1].split(',').map((x) => x.trim());
  return [Number(r), Number(g), Number(b), Number(a)];
}

/** A translucent colour painted over an opaque one. */
function over(top: string, base: string): string {
  const [r, g, b, a] = rgb(top);
  const [R, G, B] = rgb(base);
  const mix = (x: number, y: number) => Math.round(x * a + y * (1 - a));
  return `#${[mix(r, R), mix(g, G), mix(b, B)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function luminance(color: string): number {
  const [r, g, b] = rgb(color).map((v) => v / 255);
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES: [string, ThemeColors][] = [
  ['light', lightColors],
  ['dark', darkColors],
  ['light + stronger contrast', boostContrast(lightColors, false)],
  ['dark + stronger contrast', boostContrast(darkColors, true)],
];

const TEXT: (keyof ThemeColors)[] = ['text', 'subtle', 'accentText', 'success', 'warning', 'danger', 'statusUpcoming', 'statusOngoing', 'statusPast'];

function backgrounds(c: ThemeColors): Record<string, string> {
  return {
    canvas: c.bg,
    card: c.surface,
    tile: c.tile,
    raised: c.surfaceRaised,
    sunken: c.surfaceSunken,
    'success tint': over(c.successSoft, c.surface),
    'warning tint': over(c.warningSoft, c.surface),
    'danger tint': over(c.dangerSoft, c.surface),
    'accent tint': over(c.accentSoft, c.surface),
  };
}

describe.each(THEMES)('%s', (_name, c) => {
  test('every text colour is at least 4.5:1 on every background', () => {
    const failures: string[] = [];
    for (const t of TEXT) {
      for (const [bgName, bg] of Object.entries(backgrounds(c))) {
        const ratio = contrast(c[t] as string, bg);
        if (ratio < 4.5) failures.push(`${t} on ${bgName}: ${ratio.toFixed(2)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  test('text on filled controls is at least 4.5:1', () => {
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onPill, c.pill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onTile, c.tile)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onDock, c.dock)).toBeGreaterThanOrEqual(4.5);
    // The current tab: its icon (and, in Easy mode, its name) on the primary-coloured circle.
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
  });

  test('quieter text on a primary-filled card is at least 4.5:1', () => {
    // The Budget hero: "Group total", "You paid" and "Expenses" sit on the primary colour.
    expect(contrast(over(c.onPrimarySubtle, c.primary), c.primary)).toBeGreaterThanOrEqual(4.5);
  });

  test('the tour spotlight stands out from the dimmed screen', () => {
    // The ring around the explained element is at least 3:1 against everything dimmed around it.
    expect(contrast(c.spotlightRing, over(c.scrim, c.bg))).toBeGreaterThanOrEqual(3);
    expect(contrast(c.spotlightRing, over(c.scrim, c.surface))).toBeGreaterThanOrEqual(3);
    // On a light screen the dim itself is plainly visible (a dark screen can't get much darker).
    if (luminance(c.bg) > 0.5) expect(contrast(over(c.scrim, c.bg), c.bg)).toBeGreaterThanOrEqual(3);
  });

  test('outlines are at least 3:1 against the surfaces they separate', () => {
    for (const bg of [c.bg, c.surface, c.surfaceRaised]) expect(contrast(c.outline, bg)).toBeGreaterThanOrEqual(3);
  });
});

describe('sizes', () => {
  test('no text style is smaller than 12 points, and body text is at least 16', () => {
    for (const [role, style] of Object.entries(typeCustom)) expect({ role, size: style.fontSize! >= 12 }).toEqual({ role, size: true });
    expect(typeCustom.body.fontSize).toBeGreaterThanOrEqual(16);
  });

  test('body text has at least 1.5× line spacing', () => {
    expect(typeCustom.body.lineHeight! / typeCustom.body.fontSize!).toBeGreaterThanOrEqual(1.5);
  });

  test('the standard touch target is at least 48 points', () => {
    expect(spacing.touchTarget).toBeGreaterThanOrEqual(48);
  });
});
