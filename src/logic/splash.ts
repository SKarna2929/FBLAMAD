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
const TAIL = { x: 922, y: 370 };
const NOSE = { x: 1140, y: 180 };

/** Unit vector of the plane's heading in screen space (y grows downward, so "up" is negative). */
export function planeHeading(): { x: number; y: number } {
  'worklet';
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
  'worklet';
  const p = Math.max(0, Math.min(1, progress));
  const eased = p * p * p;
  const h = planeHeading();
  return { x: h.x * distance * eased + 0, y: h.y * distance * eased + 0, scale: 1 + 0.35 * eased };
}

/**
 * The gold trail as drawn in the logo: where it ends (right at the plane's tail), its width and
 * colour, all measured from the artwork. As the plane flies, a piece of this trail stretches from
 * here to the plane's tail, so the plane draws its own trail across the screen.
 */
export const TRAIL = { x: TAIL.x, y: TAIL.y, width: 32, color: '#E0A55C', mid: '#ECC285', tip: '#F5DDAE' } as const;

/**
 * The plane's tail at `progress`, in dp inside the logo box (`s` = dp per artwork pixel). The plane
 * grows about the centre of its cut-out, so its tail moves with both the flight and the growth.
 */
export function planeTailAt(progress: number, distance: number, s: number): { x: number; y: number } {
  'worklet';
  const f = flightAt(progress, distance);
  const cx = (PLANE_BOX.x + PLANE_BOX.w / 2) * s;
  const cy = (PLANE_BOX.y + PLANE_BOX.h / 2) * s;
  return { x: cx + (TAIL.x * s - cx) * f.scale + f.x, y: cy + (TAIL.y * s - cy) * f.scale + f.y };
}

/** The stretched trail: from the logo's trail end to the plane's tail, as a length and angle (radians). */
export function trailAt(progress: number, distance: number, s: number): { length: number; angle: number } {
  'worklet';
  const tail = planeTailAt(progress, distance, s);
  const dx = tail.x - TAIL.x * s;
  const dy = tail.y - TAIL.y * s;
  const h = planeHeading();
  return { length: Math.hypot(dx, dy), angle: dx === 0 && dy === 0 ? Math.atan2(h.y, h.x) : Math.atan2(dy, dx) };
}

export interface SplashTimeline {
  /** The logo and tagline stay at least this long, so the tagline can be read. */
  minHoldMs: number;
  /** A band of light sweeps across the logo once while it loads (ms after it appears). */
  sheenAt: number;
  sheenMs: number;
  /** The plane eases back a touch before launching, like a plane settling before take-off. */
  settleMs: number;
  flightMs: number;
  /** Logo, trail and tagline dissolve first (ms after launch starts)… */
  contentFadeAt: number;
  contentFadeMs: number;
  /** …then the background lifts away while the app settles in from a slight zoom. */
  revealAt: number;
  revealMs: number;
}

/** How long each part lasts. Reduce Motion (or Easy mode) skips the settle and flight and only fades. */
export function splashTimeline(calm: boolean): SplashTimeline {
  if (calm) return { minHoldMs: 900, sheenAt: 0, sheenMs: 0, settleMs: 0, flightMs: 0, contentFadeAt: 0, contentFadeMs: 220, revealAt: 200, revealMs: 300 };
  const settleMs = 180;
  const flightMs = 950;
  return { minHoldMs: 1250, sheenAt: 220, sheenMs: 1000, settleMs, flightMs, contentFadeAt: settleMs + flightMs * 0.5, contentFadeMs: 260, revealAt: 880, revealMs: 420 };
}
