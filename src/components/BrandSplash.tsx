import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, SharedValue, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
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

  const s = SPLASH_LOGO_DP / LOGO_PX;
  // Far enough along the heading that the plane leaves any screen, whichever corner it starts from.
  const distance = Math.hypot(width, height);
  const trailW = TRAIL.width * s;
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

  useEffect(() => {
    if (fontsReady) tagline.value = withDelay(120, withTiming(1, { duration: 700, easing: SMOOTH }));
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
    return { width: len, left: cx - len / 2, top: cy - trailW / 2, opacity: t.length > 0.5 ? 1 : 0, transform: [{ rotate: `${t.angle}rad` }] };
  });
  const contentStyle = useAnimatedStyle(() => ({ opacity: content.value, transform: [{ scale: 0.97 + 0.03 * content.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));
  const taglineStyle = useAnimatedStyle(() => ({ opacity: tagline.value, transform: [{ translateY: 4 * (1 - tagline.value) }] }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.screen, backdropStyle]}
      pointerEvents="none"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Together We Go. ${SPLASH_TAGLINE}`}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, contentStyle]}>
        <View style={{ width: SPLASH_LOGO_DP, height: SPLASH_LOGO_DP }}>
          <Image source={BASE} style={StyleSheet.absoluteFill} contentFit="contain" onLoad={shown} accessible={false} alt="" />
          <Animated.View style={[{ position: 'absolute', height: trailW }, trailStyle]}>
            <Contrail />
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: PLANE_BOX.x * s, top: PLANE_BOX.y * s, width: PLANE_BOX.w * s, height: PLANE_BOX.h * s }, planeStyle]}>
            <Image source={PLANE} style={StyleSheet.absoluteFill} contentFit="contain" accessible={false} alt="" />
          </Animated.View>
        </View>
        {/* Absolutely placed, so the logo stays exactly where the native launch screen drew it. */}
        <Animated.View style={[styles.taglineWrap, { top: height / 2 - SPLASH_LOGO_DP / 2 + SPLASH_LOGO_DP * LOGO_INK_BOTTOM + 22 }, taglineStyle]}>
          {fontsReady ? <Text style={styles.tagline}>{SPLASH_TAGLINE}</Text> : null}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * A contrail, not a ruler line: full width where it leaves the logo, narrowing toward the plane,
 * shading from the logo's deep gold to champagne. Drawn in a 100 × 10 box stretched to its length.
 */
function Contrail() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 10" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="contrail" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={TRAIL.color} stopOpacity="1" />
          <Stop offset="0.75" stopColor={TRAIL.mid} stopOpacity="0.95" />
          <Stop offset="1" stopColor={TRAIL.tip} stopOpacity="0.85" />
        </LinearGradient>
      </Defs>
      <Path d="M0 0 L100 3.4 L100 6.6 L0 10 Z" fill="url(#contrail)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: sand.paper, zIndex: 1000 },
  center: { alignItems: 'center', justifyContent: 'center' },
  taglineWrap: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  tagline: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10.5, letterSpacing: 2.8, textTransform: 'uppercase', color: sand.brown, textAlign: 'center' },
});
