import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, interpolate, SharedValue, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { LinearGradient as Fade } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { flightAt, LOGO_PX, planeHeading, PLANE_BOX, SPLASH_TAGLINE, splashTimeline, TRAIL, trailAt } from '@/logic/splash';
import { haptic } from '@/services/haptics';
import { isCalmMotion, SMOOTH } from '@/theme/motion';
import { sand } from '@/theme/colors';

/** Matches the native launch screen (app.json → expo-splash-screen imageWidth), so the hand-off is seamless. */
export const SPLASH_LOGO_DP = 200;
/** How much the app is zoomed while it waits under the splash; it settles to 1 as it's revealed. */
export const REVEAL_ZOOM = 0.04;

const BASE = require('../../assets/brand/logo-base.png');
const PLANE = require('../../assets/brand/logo-plane.png');
const SHEEN = require('../../assets/brand/logo-sheen.png');
/** Nested windows of the sheen, widest first: stacked at low opacity, they give the band of light soft edges. */
const SHEEN_WINDOWS = [96, 78, 62, 48, 34, 22, 12] as const;
/** The band of light leans like light from the upper left. */
const SHEEN_TILT = (22 * Math.PI) / 180;
/** The contrail's glow is this many times wider than its gold core. */
const HALO = 2.6;
/** The logo's lowest ink (the hand) sits at 82 % of its artwork height; the tagline hangs just below it. */
const LOGO_INK_BOTTOM = 0.82;
/** How far the plane eases back before launch, in dp. */
const SETTLE_DP = 3;

/**
 * Branded cold-start screen. The logo and "The World in the Palm of your Hands" show while the app
 * loads. Once `ready`: the plane settles back a touch, then launches along its heading, drawing a
 * tapered gold contrail; the logo dissolves; then the background lifts away while the app beneath
 * settles in from a slight zoom (`reveal`, 0 → 1). `onVisible` fires once the logo is drawn, so the
 * native splash can hide underneath it.
 */
export function BrandSplash({
  ready,
  fontsReady,
  reveal,
  onVisible,
  onDone,
}: {
  ready: boolean;
  fontsReady: boolean;
  reveal: SharedValue<number>;
  onVisible: () => void;
  onDone: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const mountedAt = useRef(0);
  const [visibleSent, setVisibleSent] = useState(false);
  const progress = useSharedValue(0);
  const settle = useSharedValue(0);
  const content = useSharedValue(1);
  const backdrop = useSharedValue(1);
  const tagline = useSharedValue(0);
  const ambience = useSharedValue(0);
  const sheen = useSharedValue(-1);

  const s = SPLASH_LOGO_DP / LOGO_PX;
  // Far enough along the heading that the plane leaves any screen, whichever corner it starts from.
  const distance = Math.hypot(width, height);
  const trailW = TRAIL.width * s;
  const inkBottom = height / 2 - SPLASH_LOGO_DP / 2 + SPLASH_LOGO_DP * LOGO_INK_BOTTOM;
  const heading = planeHeading();

  const shown = () => {
    if (visibleSent) return;
    setVisibleSent(true);
    onVisible();
  };

  useEffect(() => {
    mountedAt.current = Date.now();
    // If the logo never reports it has drawn, don't leave the native splash up forever.
    const t = setTimeout(shown, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Light and depth arrive just after the hand-off, so the first frame still matches the native splash.
  useEffect(() => {
    ambience.value = withTiming(1, { duration: 900, easing: SMOOTH });
    const t = splashTimeline(isCalmMotion());
    if (t.sheenMs > 0) sheen.value = withDelay(t.sheenAt, withTiming(1, { duration: t.sheenMs, easing: Easing.bezier(0.45, 0, 0.25, 1) }));
  }, [ambience, sheen]);

  useEffect(() => {
    if (fontsReady) tagline.value = withDelay(160, withTiming(1, { duration: 900, easing: SMOOTH }));
  }, [fontsReady, tagline]);

  useEffect(() => {
    if (!ready) return;
    const t = splashTimeline(isCalmMotion());
    const wait = Math.max(0, t.minHoldMs - (Date.now() - mountedAt.current));
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(
      setTimeout(() => {
        if (t.flightMs > 0) {
          // Settle back, then launch: the settle releases as the flight begins.
          settle.value = withTiming(1, { duration: t.settleMs, easing: Easing.out(Easing.quad) });
          timers.push(
            setTimeout(() => {
              haptic.tap();
              settle.value = withTiming(0, { duration: 260, easing: SMOOTH });
              // Linear time: flightAt applies the take-off easing, for the plane and its trail alike.
              progress.value = withTiming(1, { duration: t.flightMs, easing: Easing.linear });
            }, t.settleMs),
          );
        }
        content.value = withDelay(t.contentFadeAt, withTiming(0, { duration: t.contentFadeMs, easing: Easing.out(Easing.quad) }));
        reveal.value = withDelay(t.revealAt, withTiming(1, { duration: t.revealMs, easing: SMOOTH }));
        backdrop.value = withDelay(
          t.revealAt,
          withTiming(0, { duration: t.revealMs, easing: SMOOTH }, (finished) => {
            if (finished) scheduleOnRN(onDone);
          }),
        );
      }, wait),
    );
    return () => timers.forEach(clearTimeout);
  }, [ready, settle, progress, content, backdrop, reveal, onDone]);

  const planeStyle = useAnimatedStyle(() => {
    const f = flightAt(progress.value, distance);
    const back = -SETTLE_DP * settle.value;
    return { transform: [{ translateX: f.x + heading.x * back }, { translateY: f.y + heading.y * back }, { scale: f.scale }] };
  });
  // The contrail: from where the logo's trail ends to the plane's tail, recomputed every frame.
  // Placed by its centre so it rotates without a transform origin.
  const trailStyle = useAnimatedStyle(() => {
    const t = trailAt(progress.value, distance, s);
    const len = t.length + 1; // 1 dp of overlap so no seam shows where it meets the logo
    const cx = TRAIL.x * s + (Math.cos(t.angle) * (t.length - 1)) / 2;
    const cy = TRAIL.y * s + (Math.sin(t.angle) * (t.length - 1)) / 2;
    return { width: len, left: cx - len / 2, top: cy - (trailW * HALO) / 2, opacity: t.length > 0.5 ? 1 : 0, transform: [{ rotate: `${t.angle}rad` }] };
  });
  const contentStyle = useAnimatedStyle(() => ({ opacity: content.value, transform: [{ scale: 0.97 + 0.03 * content.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));
  const ambienceStyle = useAnimatedStyle(() => ({ opacity: ambience.value }));
  const ruleStyle = useAnimatedStyle(() => ({ opacity: tagline.value, transform: [{ scaleX: interpolate(tagline.value, [0, 1], [0.001, 1]) }] }));
  // The tagline resolves: it fades up while its letter-spacing tightens into place.
  const taglineStyle = useAnimatedStyle(() => ({ opacity: interpolate(tagline.value, [0.25, 1], [0, 1], 'clamp'), letterSpacing: interpolate(tagline.value, [0, 1], [5.2, 3.4]) }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.screen, backdropStyle]}
      pointerEvents="none"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Together We Go. ${SPLASH_TAGLINE}`}
    >
      {/* Warm light: the cream deepens toward the edges. */}
      <Animated.View style={[StyleSheet.absoluteFill, ambienceStyle]}>
        <Vignette width={width} height={height} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, contentStyle]}>
        {/* A soft shadow pools beneath the hand; it leaves with the logo, never lingering over the app. */}
        <Animated.View style={[StyleSheet.absoluteFill, ambienceStyle]}>
          <FloorShadow width={width} height={height} floorY={inkBottom} />
        </Animated.View>
        <View style={{ width: SPLASH_LOGO_DP, height: SPLASH_LOGO_DP }}>
          <Image source={BASE} style={StyleSheet.absoluteFill} contentFit="contain" onLoad={shown} accessible={false} alt="" />
          {SHEEN_WINDOWS.map((w) => (
            <SheenWindow key={w} width={w} sweep={sheen} />
          ))}
          <Animated.View style={[{ position: 'absolute', height: trailW * HALO }, trailStyle]}>
            <Contrail />
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: PLANE_BOX.x * s, top: PLANE_BOX.y * s, width: PLANE_BOX.w * s, height: PLANE_BOX.h * s }, planeStyle]}>
            <Image source={PLANE} style={StyleSheet.absoluteFill} contentFit="contain" accessible={false} alt="" />
          </Animated.View>
        </View>
        {/* Absolutely placed, so the logo stays exactly where the native launch screen drew it. */}
        <Animated.View style={[styles.rule, { top: inkBottom + 20 }, ruleStyle]}>
          <Fade colors={[`${TRAIL.color}00`, TRAIL.color, `${TRAIL.color}00`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={[styles.taglineWrap, { top: inkBottom + 34 }]}>
          {fontsReady ? <Animated.Text style={[styles.tagline, taglineStyle]}>{SPLASH_TAGLINE}</Animated.Text> : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * A contrail, not a ruler line: full width where it leaves the logo, narrowing toward the plane,
 * shading from the logo's deep gold to champagne, with a soft glow. Drawn in a 100 × 26 box
 * stretched to its length; the gold core is the middle 10 units, the width of the logo's trail.
 */
function Contrail() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 26" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="contrail" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={TRAIL.color} stopOpacity="1" />
          <Stop offset="0.75" stopColor={TRAIL.mid} stopOpacity="0.95" />
          <Stop offset="1" stopColor={TRAIL.tip} stopOpacity="0.85" />
        </LinearGradient>
      </Defs>
      {/* A soft glow around the trail, then its gold core: both narrow toward the plane. */}
      <Path d="M0 0 L100 9 L100 17 L0 26 Z" fill="url(#contrail)" opacity={0.14} />
      <Path d="M0 3.5 L100 11 L100 15 L0 22.5 Z" fill="url(#contrail)" opacity={0.22} />
      <Path d="M0 8 L100 11.4 L100 14.6 L0 18 Z" fill="url(#contrail)" />
    </Svg>
  );
}

/**
 * One window onto the highlight copy of the logo (light only where the gold is bright). The window
 * is a tilted strip sliding across the logo; the copy inside is counter-moved and counter-rotated so
 * it stays exactly over the logo, and only a slanted band of it shows: light passing over polished
 * metal. Several nested windows at low opacity give the band soft edges.
 */
function SheenWindow({ width, sweep }: { width: number; sweep: SharedValue<number> }) {
  const D = SPLASH_LOGO_DP;
  const tall = D * 1.8; // long enough to cover the logo at any tilt
  const cos = Math.cos(SHEEN_TILT);
  const sin = Math.sin(SHEEN_TILT);
  const windowStyle = useAnimatedStyle(() => {
    const cx = interpolate(sweep.value, [-1, 1], [-D * 0.45, D * 1.45]);
    return { opacity: sweep.value > -1 && sweep.value < 1 ? 0.17 : 0, transform: [{ translateX: cx - width / 2 }, { rotate: `${SHEEN_TILT}rad` }] };
  });
  // The logo's centre, seen from inside the tilted window, is its offset from the window's centre
  // turned back by the tilt: placing the copy there and un-rotating it keeps it registered.
  const copyStyle = useAnimatedStyle(() => {
    const cx = interpolate(sweep.value, [-1, 1], [-D * 0.45, D * 1.45]);
    const a = D / 2 - cx;
    return { transform: [{ translateX: a * cos }, { translateY: -a * sin }, { rotate: `${-SHEEN_TILT}rad` }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', top: (D - tall) / 2, left: 0, width, height: tall, overflow: 'hidden' }, windowStyle]}>
      <Animated.View style={[{ position: 'absolute', left: width / 2 - D / 2, top: tall / 2 - D / 2, width: D, height: D }, copyStyle]}>
        <Image source={SHEEN} style={{ width: D, height: D }} contentFit="contain" accessible={false} alt="" />
      </Animated.View>
    </Animated.View>
  );
}

/** The room the logo sits in: the cream deepens softly toward the edges. */
function Vignette({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height}>
      <Defs>
        <RadialGradient id="vignette" cx="50%" cy="46%" r="75%">
          <Stop offset="0" stopColor={sand.paper} stopOpacity="1" />
          <Stop offset="0.55" stopColor={sand.paper} stopOpacity="1" />
          <Stop offset="1" stopColor={sand.sand} stopOpacity="1" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#vignette)" />
    </Svg>
  );
}

/** A soft elliptical shadow beneath the hand, as if the logo rests above a surface. */
function FloorShadow({ width, height, floorY }: { width: number; height: number; floorY: number }) {
  return (
    <Svg width={width} height={height}>
      <Defs>
        <RadialGradient id="floor" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={sand.espresso} stopOpacity="0.16" />
          <Stop offset="1" stopColor={sand.espresso} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={floorY + 6} rx={SPLASH_LOGO_DP * 0.42} ry={9} fill="url(#floor)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: sand.paper, zIndex: 1000 },
  center: { alignItems: 'center', justifyContent: 'center' },
  taglineWrap: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  rule: { position: 'absolute', left: '50%', width: 56, marginLeft: -28, height: 1 },
  tagline: { fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10, letterSpacing: 3.4, textTransform: 'uppercase', color: sand.brown, textAlign: 'center' },
});
