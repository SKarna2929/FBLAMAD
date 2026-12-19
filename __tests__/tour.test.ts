import { cutout, EMPTY_TOUR, isDue, markSeen, parseTourState, placeCard, sameRect, scrollOffsetFor, showAllAgain, skipAll, targetVisible } from '@/logic/tour';

const PHONE = { width: 390, height: 844, top: 47, bottom: 34 };

describe('which tips are due', () => {
  test('an unseen set is due, and not after it is seen', () => {
    expect(isDue(EMPTY_TOUR, 'trips')).toBe(true);
    expect(isDue(markSeen(EMPTY_TOUR, 'trips'), 'trips')).toBe(false);
  });

  test('skip all turns every set off, show all again turns them back on', () => {
    const off = skipAll(markSeen(EMPTY_TOUR, 'trips'));
    expect(isDue(off, 'trips')).toBe(false);
    expect(isDue(off, 'budget')).toBe(false);
    const back = showAllAgain(off);
    expect(back).toEqual({ introDone: true, off: false, seen: [] });
    expect(isDue(back, 'trips')).toBe(true);
  });

  test('markSeen is idempotent and does not mutate its input', () => {
    const once = markSeen(EMPTY_TOUR, 'plan');
    expect(markSeen(once, 'plan').seen).toEqual(['plan']);
    expect(EMPTY_TOUR.seen).toEqual([]);
  });
});

describe('reading stored state', () => {
  test('tolerates nothing stored and junk', () => {
    expect(parseTourState(null)).toEqual(EMPTY_TOUR);
    expect(parseTourState('{bad')).toEqual(EMPTY_TOUR);
    expect(parseTourState('{"seen":"x"}').seen).toEqual([]);
  });

  test('a valid state round-trips', () => {
    const s = { introDone: true, off: false, seen: ['intro', 'trips'] };
    expect(parseTourState(JSON.stringify(s))).toEqual(s);
  });
});

describe('where the tip card goes', () => {
  const card = { width: 360, height: 300 };

  test('below a target near the top', () => {
    const p = placeCard({ x: 20, y: 100, width: 100, height: 44 }, PHONE, card);
    expect(p.side).toBe('below');
    expect(p.y).toBe(100 + 44 + 12);
  });

  test('above a target near the bottom', () => {
    const p = placeCard({ x: 20, y: 760, width: 100, height: 44 }, PHONE, card);
    expect(p.side).toBe('above');
    expect(p.y).toBe(760 - 12 - 300);
  });

  test('centred when there is no target', () => {
    expect(placeCard(null, PHONE, card).side).toBe('center');
  });

  test('a tall Easy-mode card on a short phone stays on screen', () => {
    const short = { width: 390, height: 667, top: 20, bottom: 0 };
    const p = placeCard({ x: 20, y: 300, width: 100, height: 44 }, short, { width: 360, height: 520 });
    expect(p.y).toBeGreaterThanOrEqual(short.top);
    expect(p.y + 520).toBeLessThanOrEqual(667 - short.bottom);
  });

  test('x centres on the target but stays inside the screen', () => {
    const narrow = { width: 300, height: 200 };
    expect(placeCard({ x: 0, y: 100, width: 40, height: 40 }, PHONE, narrow).x).toBe(16);
    expect(placeCard({ x: 360, y: 100, width: 30, height: 40 }, PHONE, narrow).x).toBe(390 - 16 - 300);
    // Too wide to keep both margins: centred on the screen.
    expect(placeCard({ x: 360, y: 100, width: 30, height: 40 }, PHONE, card).x).toBe(15);
  });
});

describe('the spotlight window', () => {
  test('pads the target and caps the corner radius', () => {
    expect(cutout({ x: 10, y: 10, width: 40, height: 40 }, 8)).toEqual({ x: 2, y: 2, width: 56, height: 56, r: 16 });
  });

  test('a target counts as visible only when most of it is on screen', () => {
    expect(targetVisible({ x: 0, y: 900, width: 100, height: 100 }, PHONE)).toBe(false);
    expect(targetVisible({ x: 0, y: 810 - 50, width: 100, height: 100 }, PHONE)).toBe(false);
    expect(targetVisible({ x: 0, y: 810 - 70, width: 100, height: 100 }, PHONE)).toBe(true);
  });
});

describe('scrollOffsetFor', () => {
  const view = { top: 100, height: 600 };
  test('leaves the scroll alone when the element is already comfortably in view', () => {
    expect(scrollOffsetFor({ y: 300, height: 50 }, view, 0)).toBe(0);
  });
  test('scrolls down so an element below the fold sits a third of the way down', () => {
    // Element at window y 1000 with the view scrolled to 0 → content y 900; a third of 600 is 200.
    expect(scrollOffsetFor({ y: 1000, height: 50 }, view, 0)).toBe(700);
  });
  test('scrolls up for an element above the view, never past the top', () => {
    expect(scrollOffsetFor({ y: 20, height: 50 }, view, 300)).toBe(20);
    expect(scrollOffsetFor({ y: -400, height: 50 }, view, 100)).toBe(0);
  });
  test('a tall element is brought to the top of the view', () => {
    expect(scrollOffsetFor({ y: 900, height: 700 }, view, 0)).toBe(800);
  });
});

describe('sameRect', () => {
  test('treats rects within a pixel as the same, so a finished scroll counts as settled', () => {
    expect(sameRect({ x: 10, y: 20, width: 48, height: 48 }, { x: 10.4, y: 20.6, width: 48, height: 48 })).toBe(true);
  });
  test('a rect still moving is not the same', () => {
    expect(sameRect({ x: 10, y: 20, width: 48, height: 48 }, { x: 10, y: 140, width: 48, height: 48 })).toBe(false);
  });
  test('a missing rect is never the same', () => {
    expect(sameRect(null, { x: 0, y: 0, width: 1, height: 1 })).toBe(false);
  });
});
