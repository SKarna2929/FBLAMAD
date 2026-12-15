/**
 * The 8 pt grid.
 *
 * Layout — gutters, gaps between sections, card padding, control heights — moves in steps of 8.
 * The 4 pt half-step (4, 12, 20) is for the small gaps inside a component: an icon and its label,
 * a title and its caption. Nothing in the app sits off the 4 pt grid.
 */
export const spacing = {
  /** Optical nudge only (a caption under its title). */
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  huge: 64,
  /** Horizontal screen gutter. */
  screen: 24,
  /** Inner padding of a card. */
  card: 20,
  /** WCAG 2.5.5 / Material minimum interactive target. */
  touchTarget: 48,
  radius: 16,
} as const;

/** Corner radii — generous, consistent curves. */
export const radii = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 24,
  xxl: 32,
  pill: 999,
} as const;
