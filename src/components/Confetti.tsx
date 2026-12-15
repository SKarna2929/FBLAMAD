import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { createRng } from '@/logic/avatar';
import { useCalmMotion } from '@/theme/theme';

const COLORS = ['#1C1D21', '#FF6B6B', '#F59E0B', '#10B981', '#FDBA74', '#A3A6AD', '#FFFFFF'];

interface Piece {
  x: number;
  delay: number;
  duration: number;
  size: number;
  color: string;
  spin: number;
  drift: number;
  round: boolean;
}

/** One celebratory burst. Decorative; skipped entirely when Reduce Motion is on. */
export function Confetti({ count = 46, seed = 'party' }: { count?: number; seed?: string }) {
  const { width, height } = useWindowDimensions();
  const reduce = useCalmMotion();

  const pieces = useMemo<Piece[]>(() => {
    const rng = createRng(seed);
    return Array.from({ length: count }, () => ({
      x: rng() * width,
      delay: rng() * 650,
      duration: 2200 + rng() * 1600,
      size: 7 + rng() * 8,
      color: COLORS[Math.floor(rng() * COLORS.length)],
      spin: (rng() > 0.5 ? 1 : -1) * (360 + rng() * 540),
      drift: (rng() - 0.5) * 120,
      round: rng() > 0.6,
    }));
  }, [count, seed, width]);

  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pieces.map((p, i) => (
        <ConfettiPiece key={i} piece={p} fall={height + 60} />
      ))}
    </View>
  );
}

function ConfettiPiece({ piece, fall }: { piece: Piece; fall: number }) {
  const t = useSharedValue(0);

  useEffect(() => {
    t.value = withDelay(piece.delay, withTiming(1, { duration: piece.duration, easing: Easing.out(Easing.quad) }));
  }, [piece, t]);

  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.85 ? 1 : (1 - t.value) / 0.15,
    transform: [
      { translateX: piece.x + piece.drift * t.value },
      { translateY: -40 + fall * t.value },
      { rotate: `${piece.spin * t.value}deg` },
      { rotateX: `${piece.spin * 0.7 * t.value}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 0,
          width: piece.size,
          height: piece.round ? piece.size : piece.size * 0.45,
          borderRadius: piece.round ? piece.size : 2,
          backgroundColor: piece.color,
        },
        style,
      ]}
    />
  );
}
