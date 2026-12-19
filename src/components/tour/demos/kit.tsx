import { ReactNode, useEffect } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { cancelAnimation, Easing, SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/Avatar';
import { CREW_PRESETS } from '@/logic/avatar';
import { useTheme } from '@/theme/theme';

import { DEMO_HEIGHT, type DemoProps } from './types';

/**
 * Building blocks for the tour's mini-demos. Each demo runs on one clock, `p`, that goes 0 → 1 over
 * the loop and starts again; pieces appear, move and highlight at points along it. Everything has
 * faded out by the end of the loop, so the restart is seamless. In calm motion the clock stops at
 * the demo's key frame.
 */

/** The point at which everything has faded so the loop can restart unseen. */
const OUT = 0.92;

export function useLoop({ playing, still }: DemoProps, duration = 4200, keyFrame = 0.8): SharedValue<number> {
  const p = useSharedValue(still ? keyFrame : 0);
  useEffect(() => {
    cancelAnimation(p);
    if (still) {
      p.set(keyFrame);
      return;
    }
    if (!playing) return;
    p.set(0);
    p.set(withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(p);
  }, [p, playing, still, duration, keyFrame]);
  return p;
}

/** 0 → 1 between `a` and `b` along the clock, eased in and out. */
export function seg(p: number, a: number, b: number): number {
  'worklet';
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** How visible a piece that arrives at `at` is: fades in, holds, fades out with the loop. */
export function shown(p: number, at: number, dur = 0.1): number {
  'worklet';
  return seg(p, at, at + dur) * (1 - seg(p, OUT, 1));
}

type From = 'up' | 'down' | 'left' | 'right' | 'pop' | 'fade';

/** A piece that arrives at `at` from a direction (or pops in), then leaves with the loop. */
export function Reveal({ p, at, from = 'up', dur = 0.1, children, style }: { p: SharedValue<number>; at: number; from?: From; dur?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const a = useAnimatedStyle(() => {
    const v = shown(p.value, at, dur);
    const d = (1 - v) * 14;
    const transform =
      from === 'up' ? [{ translateY: d }] : from === 'down' ? [{ translateY: -d }] : from === 'left' ? [{ translateX: -d * 2 }] : from === 'right' ? [{ translateX: d * 2 }] : from === 'pop' ? [{ scale: 0.6 + 0.4 * v }] : [];
    return { opacity: v, transform };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** A piece shown only between `from` and `to` along the clock. */
export function During({ p, from, to, children, style }: { p: SharedValue<number>; from: number; to: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const a = useAnimatedStyle(() => ({ opacity: seg(p.value, from, from + 0.06) * (1 - seg(p.value, to, to + 0.04)) }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** The stage every demo draws on; the compact size scales the same drawing down. */
export function Stage({ size, children }: { size: DemoProps['size']; children: ReactNode }) {
  const scale = DEMO_HEIGHT[size] / DEMO_HEIGHT.full;
  return (
    <View style={styles.stageOuter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={[styles.stage, { transform: [{ scale }] }]}>{children}</View>
    </View>
  );
}

/** One of the sample crew's faces. */
export function Face({ i, size = 30, ring }: { i: number; size?: number; ring?: string }) {
  return <Avatar config={CREW_PRESETS[i % CREW_PRESETS.length].avatar} size={size} framing="head" ring={ring} accessibilityLabel="" />;
}

type Tone = 'plain' | 'dark' | 'good' | 'warn' | 'bad' | 'accent';

export function Chip({ label, icon, tone = 'plain', style }: { label?: string; icon?: keyof typeof Ionicons.glyphMap; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const { colors, type } = useTheme();
  const [bg, fg] =
    tone === 'dark'
      ? [colors.primary, colors.onPrimary]
      : tone === 'good'
        ? [colors.successSoft, colors.success]
        : tone === 'warn'
          ? [colors.warningSoft, colors.warning]
          : tone === 'bad'
            ? [colors.dangerSoft, colors.danger]
            : tone === 'accent'
              ? [colors.accentSoft, colors.accentText]
              : [colors.surface, colors.text];
  return (
    <View style={[styles.chip, { backgroundColor: bg, borderColor: tone === 'plain' ? colors.border : 'transparent' }, style]}>
      {icon ? <Ionicons name={icon} size={13} color={fg} style={label ? { marginRight: 4 } : undefined} /> : null}
      {label ? (
        <Text style={[type.micro, { color: fg }]} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** A small white card, like the app's own cards. */
export function Tile({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>{children}</View>;
}

/** A short line of text in the demo's small type. */
export function Line({ children, tone = 'text', bold, style }: { children: ReactNode; tone?: 'text' | 'subtle' | 'good' | 'bad' | 'warn'; bold?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors, type } = useTheme();
  const color = tone === 'subtle' ? colors.subtle : tone === 'good' ? colors.success : tone === 'bad' ? colors.danger : tone === 'warn' ? colors.warning : colors.text;
  return (
    <View style={style}>
      <Text style={[bold ? type.label : type.caption, { color }]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/** A rounded icon badge. */
export function Badge({ icon, tone = 'plain', size = 34 }: { icon: keyof typeof Ionicons.glyphMap; tone?: Tone; size?: number }) {
  const { colors } = useTheme();
  const [bg, fg] = tone === 'dark' ? [colors.primary, colors.onPrimary] : tone === 'good' ? [colors.successSoft, colors.success] : tone === 'bad' ? [colors.dangerSoft, colors.danger] : tone === 'accent' ? [colors.accentSoft, colors.accentText] : [colors.surface, colors.text];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.5} color={fg} />
    </View>
  );
}

export const styles = StyleSheet.create({
  stageOuter: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stage: { width: 300, height: DEMO_HEIGHT.full, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  tile: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
