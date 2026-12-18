/**
 * The branded splash: the logo with the tagline while the app loads, then the plane takes off the
 * way its nose points and the app appears. Geometry is in pixels of the 1254 px logo artwork
 * (assets/brand/logo.png); the plane cut-out is assets/brand/logo-plane.png.
 */

export const SPLASH_TAGLINE = 'The World in the Palm of your Hands';

/** Size of the logo artwork, and where the plane cut-out sits in it. */
export const LOGO_PX = 1254;
export const PLANE_BOX = { x: 868, y: 165, w: 279, h: 256 } as const;

/** Where the plane's tail meets the trail, and its nose: the line it flies along. */
const TAIL = { x: 925, y: 372 };
const NOSE = { x: 1140, y: 180 };

/** Unit vector of the plane's heading in screen space (y grows downward, so "up" is negative). */
export function planeHeading(): { x: number; y: number } {
  const dx = NOSE.x - TAIL.x;
  const dy = NOSE.y - TAIL.y;
  const len = Math.hypot(dx, dy);
  return { x: dx / len, y: dy / len };
}

/**
 * Where the plane is `progress` (0–1) into its take-off: slow at first, then accelerating
 * (ease-in cubic), growing a little as it climbs toward the viewer. `distance` is how far it goes.
 */
export function flightAt(progress: number, distance: number): { x: number; y: number; scale: number } {
  const p = Math.max(0, Math.min(1, progress));
  const eased = p * p * p;
  const h = planeHeading();
  return { x: h.x * distance * eased + 0, y: h.y * distance * eased + 0, scale: 1 + 0.35 * eased };
}

/** How long each part lasts. Reduce Motion (or Easy mode) skips the flight and only fades. */
export function splashTimeline(calm: boolean): { minHoldMs: number; flightMs: number; fadeMs: number } {
  return calm ? { minHoldMs: 900, flightMs: 0, fadeMs: 250 } : { minHoldMs: 1000, flightMs: 1000, fadeMs: 380 };
}
