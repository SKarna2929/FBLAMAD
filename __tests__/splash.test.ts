import { flightAt, planeHeading, PLANE_BOX, SPLASH_TAGLINE, splashTimeline } from '../src/logic/splash';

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

  test('the plane cut-out sits in the top-right of the logo', () => {
    expect(PLANE_BOX.x).toBeGreaterThan(627);
    expect(PLANE_BOX.y + PLANE_BOX.h).toBeLessThan(627);
  });

  test('Reduce Motion skips the flight and only fades', () => {
    expect(splashTimeline(true).flightMs).toBe(0);
    expect(splashTimeline(false).flightMs).toBeGreaterThan(600);
    // Long enough to read the tagline, short enough not to slow anyone down.
    expect(splashTimeline(false).minHoldMs).toBeGreaterThanOrEqual(800);
    const t = splashTimeline(false);
    expect(t.minHoldMs + t.flightMs + t.fadeMs).toBeLessThanOrEqual(2600);
  });
});
