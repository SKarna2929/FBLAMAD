import { useEffect, useRef, useState } from 'react';
import { BackHandler, LayoutChangeEvent, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cutout, placeCard, Rect, sameRect, targetVisible, TipStep } from '@/logic/tour';
import { tipSet } from '@/logic/tourContent';
import { useTourStore } from '@/stores/tourStore';
import { DURATION, EASE, GLIDE, INSTANT, isCalmMotion } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

import { SpotlightMask } from './SpotlightMask';
import { hasTarget, measureTarget, scrollTargetIntoView } from './targets';
import { TipCard } from './TipCard';

/** How often to re-measure after a scroll, and the longest to wait for it to stop. */
const SETTLE_POLL_MS = 100;
const SETTLE_MAX_MS = 1500;
const MAX_CARD_WIDTH = 380;

/**
 * The guided tour's one overlay, mounted once above the whole app. When a tip set is running it dims
 * the screen, cuts a rounded window around the element being explained, glides that window from tip
 * to tip, and places the tip card beside it. Taps on the dimmed screen do nothing; Android back and
 * Escape on the web skip.
 */
export function TourOverlay() {
  const active = useTourStore((s) => s.active);
  const { next, back, skip, skipAll } = useTourStore.getState();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors, textScale } = useTheme();
  const reduced = useReducedMotion();
  const calm = isCalmMotion() || reduced;

  const set = active ? tipSet(active.setId) : undefined;
  const step: TipStep | undefined = set && active ? set.steps[active.index] : undefined;
  const count = set?.steps.length ?? 0;

  // Keep the last tip on screen while the overlay fades away.
  const [shown, setShown] = useState<{ step: TipStep; index: number; count: number } | null>(null);
  if (step && active && (shown?.step !== step || shown.index !== active.index)) setShown({ step, index: active.index, count });

  // Where the current tip's element is, once found (null: no element, the card sits in the middle).
  const [found, setFound] = useState<{ step: TipStep; rect: Rect | null } | null>(null);
  const ready = !!step && found?.step === step;
  const rect = ready ? found.rect : null;
  const [cardHeight, setCardHeight] = useState(0);
  // A tip set whose card didn't fit with its demo shows the rest without one.
  const [tallFor, setTallFor] = useState<string | null>(null);
  const tooTall = !!active && tallFor === active.setId;

  const easy = textScale > 1.1;
  const cardWidth = Math.min(MAX_CARD_WIDTH, width - 32);
  const demoSize = tooTall || (easy && height < 640) ? 'none' : easy || height < 700 ? 'compact' : 'full';

  // The window, the ring and the card are shared values so they move on the UI thread.
  const cx = useSharedValue(width / 2);
  const cy = useSharedValue(height / 2);
  const cw = useSharedValue(0);
  const ch = useSharedValue(0);
  const cr = useSharedValue(0);
  const dim = useSharedValue(0);
  const cardX = useSharedValue(16);
  const cardY = useSharedValue(height / 2);
  const cardOpacity = useSharedValue(0);
  const pulse = useSharedValue(0);
  const first = useRef(true);

  // Each new tip: find its element (scrolling it into view if needed), then move the window there.
  useEffect(() => {
    if (!step) return;
    let cancelled = false;
    cardOpacity.set(withTiming(0, { duration: DURATION.fast, easing: EASE }));

    const find = async (): Promise<Rect | null> => {
      if (!step.target || !hasTarget(step.target)) return null;
      const screen = { width, height, top: insets.top, bottom: insets.bottom };
      // Asking costs nothing when it's already clear of the edges and the tab bar.
      let r = await measureTarget(step.target);
      if (await scrollTargetIntoView(step.target)) {
        // A long scroll takes a while; measure until the element stops moving.
        for (let t = 0; t < SETTLE_MAX_MS && !cancelled; t += SETTLE_POLL_MS) {
          await new Promise((res) => setTimeout(res, SETTLE_POLL_MS));
          const next = await measureTarget(step.target);
          const settled = t > 0 && sameRect(r, next);
          r = next;
          if (settled) break;
        }
      }
      return r && targetVisible(r, screen) ? r : null;
    };

    void find().then((r) => {
      if (cancelled) return;
      const glide = calm || first.current ? INSTANT : GLIDE;
      if (r) {
        const c = cutout(r);
        cx.set(withTiming(c.x, glide));
        cy.set(withTiming(c.y, glide));
        cw.set(withTiming(c.width, glide));
        ch.set(withTiming(c.height, glide));
        cr.set(withTiming(c.r, glide));
      } else {
        cx.set(withTiming(width / 2, glide));
        cy.set(withTiming(height / 2, glide));
        cw.set(withTiming(0, glide));
        ch.set(withTiming(0, glide));
        cr.set(withTiming(0, glide));
      }
      dim.set(withTiming(1, { duration: calm ? DURATION.fast : DURATION.base, easing: EASE }));
      // The ring pulses once as the window arrives, so the eye goes straight to it.
      if (r && !calm) pulse.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: DURATION.base, easing: EASE }), withTiming(0, { duration: DURATION.slow * 2, easing: EASE })));
      setFound({ step, rect: r });
    });
    return () => {
      cancelled = true;
    };
    // The step object identifies the tip; the measurements depend on the screen size.
  }, [step, width, height, insets.top, insets.bottom, calm, cx, cy, cw, ch, cr, dim, cardOpacity, pulse]);

  // Place the card once both the window and the card's height are known.
  useEffect(() => {
    if (!ready || !cardHeight) return;
    const padded = rect ? cutout(rect) : null;
    const pos = placeCard(padded, { width, height, top: insets.top + 8, bottom: insets.bottom + 8 }, { width: cardWidth, height: cardHeight });
    const glide = calm || first.current ? INSTANT : GLIDE;
    cardX.set(withTiming(pos.x, glide));
    cardY.set(withTiming(pos.y, glide));
    cardOpacity.set(withTiming(1, { duration: calm ? DURATION.fast : DURATION.base, easing: EASE }));
    first.current = false;
  }, [ready, rect, cardHeight, width, height, insets.top, insets.bottom, cardWidth, calm, cardX, cardY, cardOpacity]);

  // Leaving: fade everything out and start fresh next time.
  useEffect(() => {
    if (active) return;
    dim.set(withTiming(0, { duration: DURATION.base, easing: EASE }));
    cardOpacity.set(withTiming(0, { duration: DURATION.fast, easing: EASE }));
    first.current = true;
    // Once faded, take the card away entirely.
    const t = setTimeout(() => setShown(null), DURATION.base + 40);
    return () => clearTimeout(t);
  }, [active, dim, cardOpacity]);

  // Android back and Escape on the web skip, rather than leaving the screen under the tip.
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      skip();
      return true;
    });
    let onKey: ((e: KeyboardEvent) => void) | undefined;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      onKey = (e) => {
        if (e.key === 'Escape') skip();
      };
      document.addEventListener('keydown', onKey);
    }
    return () => {
      sub.remove();
      if (onKey) document.removeEventListener('keydown', onKey);
    };
  }, [active, skip]);

  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.value }));
  const ringStyle = useAnimatedStyle(() => ({
    left: cx.value,
    top: cy.value,
    width: cw.value,
    height: ch.value,
    borderRadius: cr.value,
    opacity: cw.value > 0 ? dim.value : 0,
  }));
  const haloStyle = useAnimatedStyle(() => ({
    left: cx.value - 6,
    top: cy.value - 6,
    width: cw.value + 12,
    height: ch.value + 12,
    borderRadius: cr.value + 6,
    opacity: cw.value > 0 ? pulse.value * 0.7 : 0,
  }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ translateX: cardX.value }, { translateY: cardY.value }],
  }));

  const onCardLayout = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    const room = height - insets.top - insets.bottom - 24;
    if (active && h > room && !tooTall) setTallFor(active.setId);
    if (h !== cardHeight) setCardHeight(h);
  };

  if (!shown) return null;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={active ? 'auto' : 'none'}
      onStartShouldSetResponder={() => true}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!active}
    >
      <Animated.View style={[StyleSheet.absoluteFill, dimStyle]} pointerEvents="none">
        <SpotlightMask width={width} height={height} color={colors.scrim} x={cx} y={cy} w={cw} h={ch} r={cr} />
        <Animated.View style={[styles.halo, { borderColor: colors.spotlightRing }, haloStyle]} />
        <Animated.View style={[styles.ring, { borderColor: colors.spotlightRing }, ringStyle]} />
      </Animated.View>
      <Animated.View style={[styles.cardHost, cardStyle]} pointerEvents={active ? 'box-none' : 'none'}>
        <TipCard
          step={shown.step}
          index={shown.index}
          count={shown.count}
          width={cardWidth}
          demoSize={demoSize}
          still={calm}
          onNext={() => next(shown.count)}
          onBack={back}
          onSkip={skip}
          onSkipAll={skipAll}
          onLayout={onCardLayout}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: 2 },
  halo: { position: 'absolute', borderWidth: 4 },
  cardHost: { position: 'absolute', left: 0, top: 0 },
});
