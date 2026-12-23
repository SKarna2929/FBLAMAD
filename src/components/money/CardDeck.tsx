import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, SensorType, SharedValue, useAnimatedReaction, useAnimatedSensor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { bringToFront, TripCardId, TRIP_CARDS } from '@/logic/tripCards';
import { haptic } from '@/services/haptics';
import { EASE, SMOOTH } from '@/theme/motion';
import { useCalmMotion } from '@/theme/theme';
import { CARD_LOOK, CARD_RATIO } from './MetalCard';

/** How much of each card behind shows above the one in front. */
const PEEK = 13;
const SHRINK = 0.06;
/** Room above the front card for the two behind it. */
export const DECK_LIP = PEEK * (TRIP_CARDS.length - 1);

const LEAVE = { duration: 240, easing: EASE };
const RETURN = { duration: 460, easing: SMOOTH };
const FLIP = { duration: 640, easing: SMOOTH };
const NOW = { duration: 0 };

interface Props {
  width: number;
  /** The card that should be in front. Changing it slides the stack round to that card. */
  front: TripCardId;
  onFront: (id: TripCardId) => void;
  flipped: boolean;
  onFlip: () => void;
  /** Press and hold (only while amounts are hidden). */
  onPeek?: (holding: boolean) => void;
  /** Follow the phone's tilt with the light on the metal. Off when the screen isn't showing. */
  live: boolean;
  /** What a screen reader says for the front card. */
  spoken: string;
  renderFront: (id: TripCardId, light: SharedValue<number>) => ReactNode;
  renderBack: (id: TripCardId) => ReactNode;
}

/**
 * The stack of trip cards. Swipe the front one either way and it tucks in behind the others; tap
 * it to turn it over. Everything here has a button elsewhere on the screen (the dots, Details), so
 * nobody has to swipe.
 */
export function CardDeck({ width, front, onFront, flipped, onFlip, onPeek, live, spoken, renderFront, renderBack }: Props) {
  const calm = useCalmMotion();
  const [order, setOrder] = useState(() => bringToFront(TRIP_CARDS, front));
  const height = width / CARD_RATIO;
  const light = useSharedValue(calm ? 0.1 : -0.9);
  const tilting = live && !calm && Platform.OS !== 'web';

  const wanted = useRef(front);
  useEffect(() => {
    wanted.current = front;
  }, [front]);
  const settle = useCallback(() => setOrder((o) => bringToFront(o, wanted.current)), []);

  // One slow pass of light as the cards appear; on a phone, the tilt then takes over.
  useEffect(() => {
    if (!calm) light.value = withTiming(0.1, { duration: 1500, easing: SMOOTH });
  }, [light, calm]);

  const swiped = () => {
    const next = order[1];
    wanted.current = next;
    setOrder(bringToFront(order, next));
    onFront(next);
    haptic.select();
  };

  return (
    <View style={{ width, height: height + DECK_LIP, paddingTop: DECK_LIP }}>
      {tilting ? <TiltLight light={light} /> : null}
      {TRIP_CARDS.map((id) => {
        const depth = order.indexOf(id);
        return (
          <DeckCard
            key={id}
            depth={depth}
            width={width}
            height={height}
            flipped={flipped && depth === 0}
            leaving={depth === 0 && id !== front}
            onLeft={settle}
            onSwiped={swiped}
            onTap={onFlip}
            onPeek={onPeek}
            label={`${CARD_LOOK[id].label} card. ${spoken}`}
            onNext={() => onFront(order[1])}
            front={renderFront(id, light)}
            back={renderBack(id)}
          />
        );
      })}
    </View>
  );
}

/** Slides the light with the phone's roll. Mounted only while it's needed, so the sensor can rest. */
function TiltLight({ light }: { light: SharedValue<number> }) {
  const { sensor } = useAnimatedSensor(SensorType.ROTATION, { interval: 32 });
  useAnimatedReaction(
    () => sensor.value.roll,
    (roll) => {
      const target = Math.max(-1, Math.min(1, roll / 0.7));
      // Ease towards the reading, so a shaky hand doesn't make the light flicker.
      light.set(light.get() + (target - light.get()) * 0.12);
    },
  );
  return null;
}

interface DeckCardProps {
  depth: number;
  width: number;
  height: number;
  flipped: boolean;
  leaving: boolean;
  onLeft: () => void;
  onSwiped: () => void;
  onTap: () => void;
  onPeek?: (holding: boolean) => void;
  onNext: () => void;
  label: string;
  front: ReactNode;
  back: ReactNode;
}

function DeckCard({ depth, width, height, flipped, leaving, onLeft, onSwiped, onTap, onPeek, onNext, label, front, back }: DeckCardProps) {
  const calm = useCalmMotion();
  const x = useSharedValue(0);
  const level = useSharedValue(depth);
  const flip = useSharedValue(0);
  const active = depth === 0;
  const away = width * 1.08;

  useEffect(() => {
    level.set(withTiming(depth, calm ? NOW : RETURN));
    x.set(withTiming(0, calm ? NOW : RETURN));
  }, [depth, level, x, calm]);

  // Another card was asked for (a dot, Freeze, Limit): slide aside, then let the stack turn.
  useEffect(() => {
    if (!leaving) return;
    x.set(
      withTiming(calm ? 0 : away, calm ? NOW : LEAVE, (done) => {
      if (done) scheduleOnRN(onLeft);
      }),
    );
  }, [leaving, x, away, calm, onLeft]);

  useEffect(() => {
    flip.set(withTiming(flipped ? 1 : 0, calm ? NOW : FLIP));
  }, [flipped, flip, calm]);

  const pan = Gesture.Pan()
    .enabled(active && !leaving)
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      x.set(e.translationX);
    })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > width * 0.26 || Math.abs(e.velocityX) > 700) {
        x.set(
          withTiming(Math.sign(e.translationX || e.velocityX) * away, calm ? NOW : LEAVE, (done) => {
          if (done) scheduleOnRN(onSwiped);
          }),
        );
      } else {
        x.set(withTiming(0, RETURN));
      }
    });
  const hold = Gesture.LongPress()
    .enabled(active && onPeek != null)
    .minDuration(220)
    .maxDistance(40)
    .onStart(() => {
      if (onPeek) scheduleOnRN(onPeek, true);
    })
    .onFinalize(() => {
      if (onPeek) scheduleOnRN(onPeek, false);
    });
  const tap = Gesture.Tap()
    .enabled(active)
    .onEnd((_e, success) => {
      if (success) scheduleOnRN(onTap);
    });

  const place = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      // Scaling shrinks towards the middle, so lift by half of what the top edge lost as well.
      { translateY: -level.value * (PEEK + (height * SHRINK) / 2) },
      { rotate: `${interpolate(x.value, [-away, 0, away], [-7, 0, 7], Extrapolation.CLAMP)}deg` },
      { scale: 1 - level.value * SHRINK },
    ],
  }));
  const frontStyle = useAnimatedStyle(() => ({ opacity: flip.value < 0.5 ? 1 : 0, transform: [{ perspective: 1400 }, { rotateY: `${flip.value * 180}deg` }] }));
  const backStyle = useAnimatedStyle(() => ({ opacity: flip.value < 0.5 ? 0 : 1, transform: [{ perspective: 1400 }, { rotateY: `${flip.value * 180 - 180}deg` }] }));

  return (
    <GestureDetector gesture={Gesture.Race(pan, Gesture.Exclusive(hold, tap))} touchAction="pan-y">
      <Animated.View
        accessible={active}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Turns the card over"
        accessibilityActions={[
          { name: 'activate', label: 'Turn over' },
          { name: 'next', label: 'Next card' },
        ]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'next' ? onNext() : onTap())}
        accessibilityElementsHidden={!active}
        aria-hidden={!active}
        importantForAccessibility={active ? 'yes' : 'no-hide-descendants'}
        style={[styles.card, { top: DECK_LIP, width, height, zIndex: TRIP_CARDS.length - depth, borderRadius: width * 0.055 }, place]}
      >
        <Animated.View style={[styles.face, frontStyle]}>{front}</Animated.View>
        <Animated.View style={[styles.face, backStyle]}>{back}</Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 0, boxShadow: '0px 10px 24px rgba(0, 0, 0, 0.28)' },
  face: { ...StyleSheet.absoluteFill },
});
