import { boostContrast, darkColors, lightColors, ThemeColors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { typeCustom } from '@/theme/typography';
import { contrast, luminance, over } from './helpers/contrast';

/**
 * Readability guard. Every text colour is checked against every background it can sit on, in
 * light and dark, with and without Stronger contrast — WCAG 2.2 AA: 4.5:1 for text, 3:1 for
 * outlines. A colour change that makes anything harder to read fails here, not on someone's phone.
 */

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
