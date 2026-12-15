import { ReactNode, useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { AmbientBackground } from '@/components/AmbientBackground';
import { Avatar } from '@/components/Avatar';
import { AvatarStack } from '@/components/AvatarStack';
import { BrandMark } from '@/components/BrandMark';
import { DemoBadge } from '@/components/DemoBadge';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CREW_PRESETS } from '@/logic/avatar';
import type { RootScreenProps } from '@/navigation/types';
import { sunrise } from '@/theme/colors';
import { riseIn, settleIn } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Node layout as fractions of the stage (x, y) plus bubble size. */
const NODES = [
  { x: 0.15, y: 0.18, size: 66 },
  { x: 0.52, y: 0.07, size: 56 },
  { x: 0.86, y: 0.22, size: 68 },
  { x: 0.1, y: 0.7, size: 58 },
  { x: 0.88, y: 0.72, size: 60 },
  { x: 0.55, y: 0.93, size: 52 },
];

export default function WelcomeScreen({ navigation }: RootScreenProps<'Welcome'>) {
  const { colors, type, isDark } = useTheme();
  const { height } = useWindowDimensions();
  const stageHeight = Math.max(260, Math.min(360, height * 0.4));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="center" />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.row}>
            <BrandMark size={34} />
            <Text style={[type.h3, { color: colors.text, marginLeft: 12 }]}>Together We Go</Text>
          </View>
          <DemoBadge compact />
        </View>

        <CrewConstellation height={stageHeight} />

        <View style={styles.body}>
          <Animated.View entering={riseIn(250)}>
            <View style={styles.row}>
              <Text accessibilityRole="header" style={[type.hero, { color: colors.text }]}>
                Plan it.
              </Text>
              <View
                style={[
                  styles.crewPill,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <AvatarStack
                  avatars={CREW_PRESETS.slice(0, 3).map((p) => p.avatar)}
                  size={30}
                  max={3}
                  borderColor={colors.surface}
                  accessibilityLabel="Your crew"
                />
              </View>
            </View>
            <Text style={[type.hero, { color: colors.text }]}>Bring the crew.</Text>
            <View style={styles.row}>
              <Text style={[type.hero, { color: colors.text }]}>Go </Text>
              <View>
                <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.marker, { opacity: isDark ? 0.75 : 0.6 }]} />
                <Text style={[type.hero, { color: colors.text }]}>together.</Text>
              </View>
            </View>
            <Text style={[type.body, { color: colors.subtle, marginTop: 16 }]}>
              Build your traveler, match your vibes, and plan trips your whole crew actually agrees on.
            </Text>
          </Animated.View>

          <Animated.View entering={riseIn(400)} style={{ marginTop: 24 }}>
            <PrimaryButton
              label="Build my traveler"
              icon="sparkles"
              variant="accent"
              onPress={() => navigation.navigate('Signup')}
              accessibilityHint="Starts a four-step sign-up where you design your avatar"
            />
            <Pressable
              onPress={() => navigation.navigate('Login')}
              accessibilityRole="button"
              accessibilityLabel="Already have a passport? Sign in"
              style={styles.signIn}
              hitSlop={8}
            >
              <Text style={[type.body, { color: colors.subtle }]}>
                Already have a passport?{' '}
                <Text style={[type.button, { color: colors.text, textDecorationLine: 'underline' }]}>Sign in</Text>
              </Text>
            </Pressable>
          </Animated.View>
        </View>
      </SafeAreaView>
    </View>
  );
}

function CrewConstellation({ height }: { height: number }) {
  const { colors, type } = useTheme();
  const reduce = useCalmMotion();
  const [width, setWidth] = useState(0);
  const flow = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    flow.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1, false);
    spin.value = withRepeat(withTiming(360, { duration: 16000, easing: Easing.linear }), -1, false);
  }, [flow, spin, reduce]);

  const cx = width / 2;
  const cy = height / 2;
  const orbit = Math.min(width, height) * 0.36;

  const planeStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, marginHorizontal: 24 }}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Six travelers connected by dotted routes to an empty spot for you"
    >
      {width > 0 ? (
        <>
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Circle
              cx={cx}
              cy={cy}
              r={orbit}
              stroke={colors.subtle}
              strokeOpacity={0.25}
              strokeWidth={1.5}
              strokeDasharray="2 7"
              fill="none"
            />
            {NODES.map((n, i) => (
              <Route
                key={i}
                from={{ x: n.x * width, y: n.y * height }}
                to={{ x: cx, y: cy }}
                bend={i % 2 === 0 ? 0.18 : -0.18}
                color={colors.accent}
                flow={flow}
              />
            ))}
          </Svg>

          <Animated.View
            pointerEvents="none"
            style={[
              { position: 'absolute', left: cx - orbit, top: cy - orbit, width: orbit * 2, height: orbit * 2 },
              planeStyle,
            ]}
          >
            <View style={[styles.plane, { left: orbit - 15, top: -15, backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="airplane" size={16} color={colors.accent} style={{ transform: [{ rotate: '0deg' }] }} />
            </View>
          </Animated.View>

          <YouBubble x={cx} y={cy} />

          {NODES.map((n, i) => {
            const preset = CREW_PRESETS[i];
            return (
              <FloatingNode key={preset.name} index={i} x={n.x * width} y={n.y * height} size={n.size}>
                <Avatar config={preset.avatar} size={n.size} ring={colors.bg} accessibilityLabel="" />
                <View style={[styles.emojiBadge, { backgroundColor: colors.surface, borderColor: colors.bg }]}>
                  <Text style={{ fontSize: 12 }}>{preset.vibeEmoji}</Text>
                </View>
                <Text style={[type.caption, styles.nodeName, { color: colors.subtle }]}>{preset.name}</Text>
              </FloatingNode>
            );
          })}
        </>
      ) : null}
    </View>
  );
}

function Route({
  from,
  to,
  bend,
  color,
  flow,
}: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  bend: number;
  color: string;
  flow: SharedValue<number>;
}) {
  const mx = (from.x + to.x) / 2 - (to.y - from.y) * bend;
  const my = (from.y + to.y) / 2 + (to.x - from.x) * bend;
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: -flow.value * 18 }));
  return (
    <AnimatedPath
      d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
      stroke={color}
      strokeOpacity={0.55}
      strokeWidth={2}
      strokeLinecap="round"
      strokeDasharray="0.5 8.5"
      fill="none"
      animatedProps={animatedProps}
    />
  );
}

function FloatingNode({
  index,
  x,
  y,
  size,
  children,
}: {
  index: number;
  x: number;
  y: number;
  size: number;
  children: ReactNode;
}) {
  const reduce = useCalmMotion();
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    bob.value = withDelay(
      index * 260,
      withRepeat(withTiming(1, { duration: 3600 + index * 240, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [bob, index, reduce]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -3 + bob.value * 6 }] }));
  const outer = size + 8;

  return (
    <Animated.View
      entering={settleIn(120 + index * 70)}
      style={{ position: 'absolute', left: x - outer / 2, top: y - outer / 2, alignItems: 'center' }}
    >
      <Animated.View style={[{ alignItems: 'center' }, style]}>{children}</Animated.View>
    </Animated.View>
  );
}

function YouBubble({ x, y }: { x: number; y: number }) {
  const { colors, type, isDark } = useTheme();
  const reduce = useCalmMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.out(Easing.cubic) }), -1, false);
  }, [pulse, reduce]);

  const halo = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.3 }],
    opacity: 0.5 * (1 - pulse.value),
  }));

  const size = 96;
  const strong = colors.accent;

  return (
    <View style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, alignItems: 'center' }}>
      <Animated.View style={[styles.youHalo, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accent }, halo]} />
      <View
        style={[
          styles.you,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: strong,
            backgroundColor: isDark ? colors.surfaceRaised : colors.surface,
          },
        ]}
      >
        <View style={[styles.youCore, { backgroundColor: colors.accent }]}>
          <Ionicons name="add" size={30} color={colors.onAccent} />
        </View>
      </View>
      <View style={[styles.youLabel, { backgroundColor: strong }]}>
        <Text style={[type.caption, { color: colors.onPrimary }]}>You?</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 24, paddingBottom: 12 },
  crewPill: {
    marginLeft: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  marker: {
    position: 'absolute',
    left: -4,
    right: -4,
    bottom: 6,
    height: 16,
    borderRadius: 6,
  },
  signIn: { alignSelf: 'center', paddingVertical: 16, marginTop: 4 },
  plane: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '90deg' }],
  },
  emojiBadge: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeName: { marginTop: 4 },
  youHalo: { position: 'absolute', top: 0, left: 0 },
  you: { borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  youCore: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  youLabel: { marginTop: -12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
});
