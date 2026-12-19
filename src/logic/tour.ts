import type { DemoId } from '@/components/tour/demos/ids';

/** Names one looping mini-demo (the list lives in `src/components/tour/demos/ids.ts`). */
export type { DemoId };

/**
 * The guided tour's rules, kept pure so they can be tested without a phone: which tip sets are due,
 * how "seen" and "skip all" are remembered, where the tip card goes, and the shape of the spotlight.
 */

export type Rect = { x: number; y: number; width: number; height: number };


/** One stop. With no `target` the card sits in the middle of the screen and nothing is cut out. */
export interface TipStep {
  target?: string;
  title: string;
  body: string;
  demo: DemoId;
}

/** A screen's tips. `covers` names the Help & features areas these tips explain. */
export interface TipSet {
  id: string;
  steps: TipStep[];
  covers: string[];
}

/** What one account has seen on this phone. */
export interface TourState {
  introDone: boolean;
  off: boolean;
  seen: string[];
}

export const EMPTY_TOUR: TourState = Object.freeze({ introDone: false, off: false, seen: [] as string[] }) as TourState;

export function isDue(state: TourState, setId: string): boolean {
  return !state.off && !state.seen.includes(setId);
}

export function markSeen(state: TourState, setId: string): TourState {
  return state.seen.includes(setId) ? state : { ...state, seen: [...state.seen, setId] };
}

export function skipAll(state: TourState): TourState {
  return { ...state, off: true };
}

/** Tips come back on. The intro stays done: it only plays again when someone asks for it. */
export function showAllAgain(_state: TourState): TourState {
  return { introDone: true, off: false, seen: [] };
}

export function parseTourState(raw: string | null): TourState {
  if (!raw) return { ...EMPTY_TOUR, seen: [] };
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof TourState, unknown>>;
    return {
      introDone: v.introDone === true,
      off: v.off === true,
      seen: Array.isArray(v.seen) ? v.seen.filter((s): s is string => typeof s === 'string') : [],
    };
  } catch {
    return { ...EMPTY_TOUR, seen: [] };
  }
}

/** The usable screen: its size and the safe-area insets at the top and bottom. */
export type Screen = { width: number; height: number; top: number; bottom: number };

const EDGE = 16;

/**
 * Puts the tip card below the target if it fits, else above, else on whichever side has more room,
 * then clamps it inside the safe area. It never covers the target when there is room not to.
 */
export function placeCard(
  target: Rect | null,
  screen: Screen,
  card: { width: number; height: number },
  gap = 12,
): { x: number; y: number; side: 'above' | 'below' | 'center' } {
  // A card too wide for both margins is centred on the screen instead.
  const fits = screen.width - EDGE * 2 >= card.width;
  const minX = fits ? EDGE : (screen.width - card.width) / 2;
  const maxX = fits ? screen.width - EDGE - card.width : minX;
  const minY = screen.top;
  const maxY = Math.max(screen.top, screen.height - screen.bottom - card.height);
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

  if (!target) {
    return { x: clamp((screen.width - card.width) / 2, minX, maxX), y: clamp((screen.height - card.height) / 2, minY, maxY), side: 'center' };
  }
  const x = clamp(target.x + target.width / 2 - card.width / 2, minX, maxX);
  const below = target.y + target.height + gap;
  const above = target.y - gap - card.height;
  if (below + card.height <= screen.height - screen.bottom) return { x, y: below, side: 'below' };
  if (above >= screen.top) return { x, y: above, side: 'above' };
  const roomBelow = screen.height - screen.bottom - below;
  const roomAbove = target.y - gap - screen.top;
  return roomBelow >= roomAbove ? { x, y: clamp(below, minY, maxY), side: 'below' } : { x, y: clamp(above, minY, maxY), side: 'above' };
}

/** The spotlight's window: the target plus padding, with a corner radius that never exceeds 16. */
export function cutout(target: Rect, pad = 8): Rect & { r: number } {
  const height = target.height + pad * 2;
  return { x: target.x - pad, y: target.y - pad, width: target.width + pad * 2, height, r: Math.min(16, height / 2) };
}

/** True when at least 60% of the target is inside the safe screen, so the spotlight frames something real. */
export function targetVisible(target: Rect, screen: Screen): boolean {
  const area = target.width * target.height;
  if (area <= 0) return false;
  const w = Math.min(target.x + target.width, screen.width) - Math.max(target.x, 0);
  const h = Math.min(target.y + target.height, screen.height - screen.bottom) - Math.max(target.y, screen.top);
  if (w <= 0 || h <= 0) return false;
  return (w * h) / area >= 0.6;
}

/**
 * Where to scroll a scroll view so an element is in view: left alone when it already fits, else
 * brought to a third of the way down (or to the top when it's taller than the view). `el.y` is in
 * window coordinates, `view` is the scroll view's frame in the window, `offset` its current scroll.
 */
export function scrollOffsetFor(el: { y: number; height: number }, view: { top: number; height: number }, offset: number): number {
  if (el.y >= view.top && el.y + el.height <= view.top + view.height) return offset;
  const contentY = el.y - view.top + offset;
  const lead = el.height > view.height ? 0 : Math.round(view.height / 3);
  return Math.max(0, contentY - lead);
}

/** True when two measurements are within a pixel of each other: the element has stopped moving. */
export function sameRect(a: Rect | null, b: Rect | null): boolean {
  if (!a || !b) return false;
  return Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1;
}
