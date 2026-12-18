import { flightAt, planeHeading, planeTailAt, PLANE_BOX, SPLASH_TAGLINE, splashTimeline, TRAIL, trailAt } from '../src/logic/splash';

describe('the branded splash screen', () => {
  test('shows the tagline exactly as written', () => {
    expect(SPLASH_TAGLINE).toBe('The World in the Palm of your Hands');
  });

  test('the plane flies the way its nose points: up and to the right', () => {
    const h = planeHeading();
    expect(h.x).toBeGreaterThan(0.6);
    expect(h.y).toBeLessThan(-0.6);
    expect(Math.hypot(h.x, h.y)).toBeCloseTo(1, 5);
  });

  test('the flight starts in place and ends fully off a phone screen', () => {
    const start = flightAt(0, 900);
    expect(start).toEqual({ x: 0, y: 0, scale: 1 });
    const end = flightAt(1, 900);
    expect(Math.hypot(end.x, end.y)).toBeCloseTo(900, 0);
    expect(end.scale).toBeGreaterThan(1);
  });

  test('it takes off slowly and speeds up, like a real plane', () => {
    const quarter = Math.hypot(flightAt(0.25, 1000).x, flightAt(0.25, 1000).y);
    const half = Math.hypot(flightAt(0.5, 1000).x, flightAt(0.5, 1000).y);
    expect(quarter).toBeLessThan(250);
    expect(half - quarter).toBeGreaterThan(quarter);
  });

  describe('the trail follows the plane', () => {
    const s = 200 / 1254;

    test('before take-off there is no extra trail', () => {
      expect(trailAt(0, 900, s).length).toBe(0);
    });

    test('the trail runs from where the logo’s trail ends right up to the plane’s tail', () => {
      for (const p of [0.3, 0.6, 1]) {
        const t = trailAt(p, 900, s);
        const tail = planeTailAt(p, 900, s);
        const end = { x: TRAIL.x * s + Math.cos(t.angle) * t.length, y: TRAIL.y * s + Math.sin(t.angle) * t.length };
        expect(end.x).toBeCloseTo(tail.x, 4);
        expect(end.y).toBeCloseTo(tail.y, 4);
      }
    });

    test('it points the way the plane flies and grows as the plane goes', () => {
      const h = planeHeading();
      const t = trailAt(0.8, 900, s);
      expect(Math.abs(t.angle - Math.atan2(h.y, h.x))).toBeLessThan(0.1);
      expect(trailAt(0.9, 900, s).length).toBeGreaterThan(trailAt(0.5, 900, s).length);
    });
  });

  test('the plane cut-out sits in the top-right of the logo', () => {
    expect(PLANE_BOX.x).toBeGreaterThan(627);
    expect(PLANE_BOX.y + PLANE_BOX.h).toBeLessThan(627);
  });

  test('Reduce Motion skips the settle and the flight, and only fades', () => {
    const calm = splashTimeline(true);
    expect(calm.settleMs).toBe(0);
    expect(calm.flightMs).toBe(0);
    expect(calm.revealMs).toBeGreaterThan(0);
  });

  test('the plane settles back briefly before it launches, then flies', () => {
    const t = splashTimeline(false);
    expect(t.settleMs).toBeGreaterThan(100);
    expect(t.settleMs).toBeLessThan(300);
    expect(t.flightMs).toBeGreaterThan(600);
  });

  test('the logo dissolves before the background lifts, so it never ghosts over the app', () => {
    const t = splashTimeline(false);
    expect(t.contentFadeAt + t.contentFadeMs).toBeLessThanOrEqual(t.revealAt + 40);
    expect(t.revealAt).toBeGreaterThan(t.contentFadeAt);
  });

  test('the gold sheen crosses the logo once, and finishes before the plane takes off', () => {
    const t = splashTimeline(false);
    expect(t.sheenMs).toBeGreaterThan(600);
    expect(t.sheenAt + t.sheenMs).toBeLessThanOrEqual(t.minHoldMs);
    expect(splashTimeline(true).sheenMs).toBe(0);
  });

  test('long enough to read the tagline, short enough not to slow anyone down', () => {
    const t = splashTimeline(false);
    expect(t.minHoldMs).toBeGreaterThanOrEqual(800);
    expect(t.minHoldMs + t.revealAt + t.revealMs).toBeLessThanOrEqual(2600);
  });
});
