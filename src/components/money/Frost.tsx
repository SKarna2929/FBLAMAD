import { useEffect, useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Extrapolation, interpolate, SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { EASE } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';

/** Where the ice crystals grow: position across and down the card, size, turn, and when they start. */
const CRYSTALS = [
  { x: 0.0, y: 0.4, size: 46, turn: 12, from: 0 },
  { x: 0.93, y: 0.1, size: 58, turn: 40, from: 0.05 },
  { x: 0.98, y: 0.62, size: 40, turn: 5, from: 0.18 },
  { x: 0.2, y: 0.99, size: 54, turn: 22, from: 0.1 },
  { x: 0.84, y: 0.95, size: 52, turn: 50, from: 0.22 },
  { x: 0.34, y: 0.02, size: 34, turn: 30, from: 0.28 },
  { x: 0.66, y: 0.05, size: 26, turn: 8, from: 0.4 },
  { x: 0.5, y: 0.97, size: 34, turn: 18, from: 0.34 },
  { x: 0.2, y: 0.46, size: 20, turn: 44, from: 0.5 },
  { x: 0.76, y: 0.36, size: 18, turn: 26, from: 0.55 },
] as const;

/** One arm of a crystal, drawn upwards from the centre of a 48-unit box. */
const ARM = 'M24 24V4M24 11l-4-4M24 11l4-4M24 17l-5-5M24 17l5-5';

function Crystal({ x, y, size, turn, from, frost, width, height }: (typeof CRYSTALS)[number] & { frost: SharedValue<number>; width: number; height: number }) {
  const style = useAnimatedStyle(() => {
    const grown = interpolate(frost.value, [from, from + 0.45], [0, 1], Extrapolation.CLAMP);
    return { opacity: grown, transform: [{ rotate: `${turn - 20 * (1 - grown)}deg` }, { scale: 0.4 + 0.6 * grown }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: x * width - size / 2, top: y * height - size / 2, width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <G stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <Path key={a} d={ARM} transform={`rotate(${a} 24 24)`} />
          ))}
        </G>
      </Svg>
    </Animated.View>
  );
}

/** Frost that creeps in from a frozen card's edges, with "Frozen" spelled out in the middle. */
export function Frost({ on, width, height }: { on: boolean; width: number; height: number }) {
  const { type } = useTheme();
  const calm = useCalmMotion();
  const rime = `rime${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const frost = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    frost.value = withTiming(on ? 1 : 0, { duration: calm ? 0 : on ? 900 : 380, easing: EASE });
  }, [frost, on, calm]);
  const haze = useAnimatedStyle(() => ({ opacity: interpolate(frost.value, [0, 0.6], [0, 1], Extrapolation.CLAMP) }));
  const pill = useAnimatedStyle(() => ({ opacity: interpolate(frost.value, [0.35, 0.8], [0, 1], Extrapolation.CLAMP) }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: width * 0.055, overflow: 'hidden' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, haze]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id={rime} cx="50%" cy="50%" rx="72%" ry="80%">
              <Stop offset="0" stopColor="#DCE8F0" stopOpacity={0.28} />
              <Stop offset="0.6" stopColor="#CFE0EC" stopOpacity={0.42} />
              <Stop offset="1" stopColor="#BFD6E6" stopOpacity={0.8} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#${rime})`} />
        </Svg>
      </Animated.View>
      {CRYSTALS.map((c) => (
        <Crystal key={`${c.x}-${c.y}`} {...c} frost={frost} width={width} height={height} />
      ))}
      <View style={[StyleSheet.absoluteFill, styles.centre]}>
        <Animated.View style={[styles.pill, pill]}>
          <Ionicons name="snow" size={16} color="#F8F4ED" />
          <Text maxFontSizeMultiplier={1.2} style={[type.label, styles.pillText]}>
            Frozen
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(24,22,20,0.86)' },
  pillText: { color: '#F8F4ED' },
});
