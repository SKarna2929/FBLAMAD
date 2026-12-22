/**
 * The trip cards' finishes: brushed metal, warm like the rest of the palette. Each finish is a
 * diagonal run of light and shade; `ink` is the engraved lettering, ≥ 4.5:1 on every stop
 * (checked by __tests__/tripCards.test.ts).
 */
export interface Metal {
  stops: readonly [string, string, string, string, string];
  ink: string;
  /** How bright the moving band of light is on this finish. */
  sheen: number;
  /** The bright bevel along the card's edge. */
  edge: string;
}

export const metals = {
  titanium: { stops: ['#F1EEE9', '#C9C4BB', '#E4E0D9', '#B9B3A9', '#D3CEC5'], ink: '#2A2622', sheen: 0.6, edge: 'rgba(255,255,255,0.7)' },
  champagne: { stops: ['#F3E3C3', '#D0AE76', '#EBD4A6', '#BC965B', '#DCBF8A'], ink: '#2B1D0B', sheen: 0.5, edge: 'rgba(255,246,224,0.7)' },
  graphite: { stops: ['#5B5751', '#2E2B28', '#4A4641', '#1F1D1B', '#393632'], ink: '#F4EFE6', sheen: 0.16, edge: 'rgba(255,255,255,0.3)' },
} satisfies Record<string, Metal>;

/** The deep, warm stage the cards sit on. The same in both themes, a touch cooler in dark. */
export interface Stage {
  fill: readonly [string, string];
  ink: string;
  subtle: string;
}

export function stageFor(isDark: boolean): Stage {
  return {
    fill: isDark ? ['#24252B', '#17181C'] : ['#2E2924', '#161311'],
    ink: '#F8F4ED',
    subtle: '#BDB5A9',
  };
}
