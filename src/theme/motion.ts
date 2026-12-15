import { Easing, EntryAnimationsValues, ExitAnimationsValues, LayoutAnimation, LinearTransition, withDelay, withTiming } from 'react-native-reanimated';

/**
 * One motion language for the whole app: short, eased, never springy.
 *
 * Every animation uses timing curves whose control points stay inside 0…1, so nothing overshoots,
 * wobbles or bounces — things glide into place and stop, like iOS sheets and navigation.
 *   SMOOTH  cubic-bezier(0.32, 0.72, 0, 1) — the iOS sheet curve: quick start, long gentle settle
 *   EASE    cubic-bezier(0.25, 0.1, 0.25, 1) — the classic UIKit / CSS "ease", for fades
 * Durations stay under 0.4 s so motion never gets in the way.
 */
export const SMOOTH = Easing.bezier(0.32, 0.72, 0, 1);
export const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

export const DURATION = { press: 140, release: 220, fast: 180, base: 280, slow: 380 } as const;

/**
 * Timing config for `withTiming`.
 *
 * THREADING RULE: code inside `useAnimatedStyle`, gesture callbacks (`onUpdate`, `onEnd`…) and
 * entering/exiting functions runs on the phone's UI thread, where only worklets may be called.
 * Calling a plain function there works in a browser but closes the app on a phone. So `smooth`
 * is itself a worklet, and UI-thread code should prefer the ready-made `GLIDE` object.
 */
export function smooth(duration: number = DURATION.base) {
  'worklet';
  return { duration, easing: SMOOTH };
}

/** The default glide as plain data — safe to read from any thread. */
export const GLIDE = { duration: DURATION.base, easing: SMOOTH };
/** What a glide becomes when motion should be calm: the thing simply arrives. */
export const INSTANT = { duration: 0, easing: EASE };

/**
 * CALM MOTION — the app's own Reduce motion setting (and Easy mode). App sets this flag from the
 * settings before anything renders. The entrance and exit presets below read it when they are
 * created (on the JavaScript thread), and turn slides, rises and zooms into plain fades. The
 * phone's own Reduce Motion is honoured separately: Reanimated applies it to every animation.
 */
let calm = false;

export function setCalmMotion(on: boolean): void {
  calm = on;
}

export function isCalmMotion(): boolean {
  return calm;
}

/** Content fades in while rising a few points into place. */
export function riseIn(delay = 0, distance = 10, duration: number = DURATION.slow) {
  if (calm) distance = 0;
  return (_values: EntryAnimationsValues): LayoutAnimation => {
    'worklet';
    const cfg = { duration, easing: SMOOTH };
    return {
      initialValues: { opacity: 0, transform: [{ translateY: distance }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: duration * 0.8, easing: EASE })),
        transform: [{ translateY: withDelay(delay, withTiming(0, cfg)) }],
      },
    };
  };
}

/** A step of a multi-step flow glides in from the side it's coming from (1 = forward). */
export function slideIn(direction: 1 | -1, distance = 28, duration: number = DURATION.slow) {
  if (calm) distance = 0;
  return (_values: EntryAnimationsValues): LayoutAnimation => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateX: distance * direction }] },
      animations: {
        opacity: withTiming(1, { duration: duration * 0.7, easing: EASE }),
        transform: [{ translateX: withTiming(0, { duration, easing: SMOOTH }) }],
      },
    };
  };
}

/** Gentle fade-and-settle for things that appear on their own (badges, pills, celebratory marks). */
export function settleIn(delay = 0, duration: number = DURATION.slow) {
  const from = calm ? 1 : 0.96;
  return (_values: EntryAnimationsValues): LayoutAnimation => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ scale: from }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: duration * 0.8, easing: EASE })),
        transform: [{ scale: withDelay(delay, withTiming(1, { duration, easing: SMOOTH })) }],
      },
    };
  };
}

/** Fades out while drifting down a little. */
export function sinkOut(distance = 10, duration: number = DURATION.fast) {
  if (calm) distance = 0;
  return (_values: ExitAnimationsValues): LayoutAnimation => {
    'worklet';
    return {
      initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
      animations: {
        opacity: withTiming(0, { duration, easing: EASE }),
        transform: [{ translateY: withTiming(distance, { duration, easing: EASE }) }],
      },
    };
  };
}

/** Layout changes (a card opening, a list reflowing) glide instead of springing. */
export const smoothLayout = LinearTransition.duration(DURATION.base).easing(SMOOTH);

/** A bottom sheet glides up from below the screen while its backdrop fades in separately. */
export function sheetIn(distance = 520, duration = 420) {
  if (calm) distance = 0;
  return (_values: EntryAnimationsValues): LayoutAnimation => {
    'worklet';
    return {
      initialValues: { transform: [{ translateY: distance }] },
      animations: { transform: [{ translateY: withTiming(0, { duration, easing: SMOOTH }) }] },
    };
  };
}
