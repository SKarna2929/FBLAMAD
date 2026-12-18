import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { flightAt, LOGO_PX, PLANE_BOX, SPLASH_TAGLINE, splashTimeline, TRAIL, trailAt } from '@/logic/splash';
import { isCalmMotion } from '@/theme/motion';
import { sand } from '@/theme/colors';

/** Matches the native launch screen (app.json → expo-splash-screen imageWidth), so the hand-off is seamless. */
export const SPLASH_LOGO_DP = 200;

const BASE = require('../../assets/brand/logo-base.png');
const PLANE = require('../../assets/brand/logo-plane.png');

/**
 * Branded cold-start screen. The logo and "The World in the Palm of your Hands" show while the app
 * loads; once `ready`, the plane takes off along its heading, the screen fades, and `onDone` fires.
 * `onVisible` fires once the logo is drawn, so the native splash can hide underneath it.
 */
export function BrandSplash({ ready, fontsReady, onVisible, onDone }: { ready: boolean; fontsReady: boolean; onVisible: () => void; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const mountedAt = useRef(0);
  const [visibleSent, setVisibleSent] = useState(false);
  const progress = useSharedValue(0);
  const fade = useSharedValue(1);
  const tagline = useSharedValue(0);

  const s = SPLASH_LOGO_DP / LOGO_PX;
  // Far enough along the heading that the plane leaves any screen, whichever corner it starts from.
  const distance = Math.hypot(width, height);
  const trailW = TRAIL.width * s;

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
    if (fontsReady) tagline.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
  }, [fontsReady, tagline]);

  useEffect(() => {
    if (!ready) return;
    const { minHoldMs, flightMs, fadeMs } = splashTimeline(isCalmMotion());
    const wait = Math.max(0, minHoldMs - (Date.now() - mountedAt.current));
    const t = setTimeout(() => {
      const fadeOut = () => {
        fade.value = withTiming(0, { duration: fadeMs, easing: Easing.out(Easing.quad) }, (finished) => {
          if (finished) scheduleOnRN(onDone);
        });
      };
      if (flightMs === 0) return fadeOut();
      // Linear time: flightAt applies the take-off easing, for the plane and its trail alike.
      progress.value = withTiming(1, { duration: flightMs, easing: Easing.linear });
      // The screen starts fading as the plane clears the logo, so the app is there when it's gone.
      setTimeout(fadeOut, flightMs * 0.62);
    }, wait);
    return () => clearTimeout(t);
  }, [ready, fade, progress, onDone]);

  const planeStyle = useAnimatedStyle(() => {
    const f = flightAt(progress.value, distance);
    return { transform: [{ translateX: f.x }, { translateY: f.y }, { scale: f.scale }] };
  });
  // The plane draws its trail: a strip of the logo's gold from where the trail ended to the plane's
  // tail, recomputed every frame. Placed by its centre so it rotates without a transform origin.
  const trailStyle = useAnimatedStyle(() => {
    const t = trailAt(progress.value, distance, s);
    const len = t.length + 1; // 1 dp of overlap so no seam shows where it meets the logo
    const cx = TRAIL.x * s + (Math.cos(t.angle) * (t.length - 1)) / 2;
    const cy = TRAIL.y * s + (Math.sin(t.angle) * (t.length - 1)) / 2;
    return { width: len, left: cx - len / 2, top: cy - trailW / 2, opacity: t.length > 0.5 ? 1 : 0, transform: [{ rotate: `${t.angle}rad` }] };
  });
  const screenStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const taglineStyle = useAnimatedStyle(() => ({ opacity: tagline.value, transform: [{ translateY: 6 * (1 - tagline.value) }] }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, screenStyle]} accessible accessibilityRole="image" accessibilityLabel={`Together We Go. ${SPLASH_TAGLINE}`}>
      <View style={{ width: SPLASH_LOGO_DP, height: SPLASH_LOGO_DP }}>
        <Image source={BASE} style={StyleSheet.absoluteFill} contentFit="contain" onLoad={shown} accessible={false} alt="" />
        <Animated.View style={[{ position: 'absolute', height: trailW, backgroundColor: TRAIL.color }, trailStyle]} />
        <Animated.View style={[{ position: 'absolute', left: PLANE_BOX.x * s, top: PLANE_BOX.y * s, width: PLANE_BOX.w * s, height: PLANE_BOX.h * s }, planeStyle]}>
          <Image source={PLANE} style={StyleSheet.absoluteFill} contentFit="contain" accessible={false} alt="" />
        </Animated.View>
      </View>
      {/* Absolutely placed, so the logo stays exactly where the native launch screen drew it. */}
      <Animated.View style={[styles.taglineWrap, { top: height / 2 + SPLASH_LOGO_DP / 2 + 20 }, taglineStyle]}>
        {fontsReady ? <Text style={styles.tagline}>{SPLASH_TAGLINE}</Text> : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: sand.paper, alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  taglineWrap: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  tagline: { fontFamily: 'InstrumentSerif_400Regular_Italic', fontSize: 17, letterSpacing: 0.3, color: sand.brown, textAlign: 'center' },
});
