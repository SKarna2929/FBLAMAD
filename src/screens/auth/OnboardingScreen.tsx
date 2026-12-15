import { ReactNode, useRef, useState } from 'react';
import { ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle } from 'react-native-svg';

import { AvatarStack } from '@/components/AvatarStack';
import { BrandMark } from '@/components/BrandMark';
import { GlassView } from '@/components/GlassView';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CREW_PRESETS } from '@/logic/avatar';
import type { RootScreenProps } from '@/navigation/types';
import { useAppStore } from '@/stores/appStore';
import { brand, sunrise } from '@/theme/colors';
import { images } from '@/theme/images';
import { riseIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

interface Slide {
  key: string;
  image: number;
  overline: string;
  title: string;
  body: string;
  overlay: ReactNode;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function OnboardingScreen({ navigation }: RootScreenProps<'Onboarding'>) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { type } = useTheme();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollX = useSharedValue(0);
  const [index, setIndex] = useState(0);

  const slides: Slide[] = [
    {
      key: 'plan',
      image: images.plan,
      overline: 'Plan together',
      title: 'One trip.\nThe whole crew.',
      body: 'Create a trip, share an invite code, and keep dates, plans and people in one place.',
      overlay: <PlanOverlay />,
    },
    {
      key: 'swipe',
      image: images.swipe,
      overline: 'Swipe to shape',
      title: 'Swipe. Match.\nDone deciding.',
      body: 'Everyone swipes privately on activities. Only the crew’s matches make the itinerary.',
      overlay: <SwipeOverlay />,
    },
    {
      key: 'budget',
      image: images.budget,
      overline: 'Quiet budget',
      title: 'Split costs.\nSkip the awkward.',
      body: 'Set a private daily limit. The group only sees a shared comfort zone — never your number.',
      overlay: <BudgetOverlay />,
    },
    {
      key: 'story',
      image: images.story,
      overline: 'Story board',
      title: 'Relive every\nmoment.',
      body: 'Photos and check-ins become one shared trip story, ready for Instagram Stories.',
      overlay: <StoryOverlay />,
    },
  ];
  const last = slides.length - 1;

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  useAnimatedReaction(
    () => Math.round(scrollX.value / Math.max(width, 1)),
    (cur, prev) => {
      if (cur !== prev) scheduleOnRN(setIndex, cur);
    },
    [width],
  );

  const finish = () => {
    completeOnboarding();
    navigation.replace('Welcome');
  };

  const next = () => {
    if (index >= last) return finish();
    scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <StatusBar style="light" />
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        accessibilityLabel="Introduction"
      >
        {slides.map((s, i) => (
          <SlidePage key={s.key} slide={s} i={i} width={width} height={height} scrollX={scrollX} />
        ))}
      </Animated.ScrollView>

      {/* Story-style progress + header */}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <View style={styles.segments} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {slides.map((s, i) => (
            <Segment key={s.key} i={i} width={width} scrollX={scrollX} />
          ))}
        </View>
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <BrandMark size={30} />
            <Text style={[type.h3, { color: '#fff', marginLeft: 12 }]}>Together We Go</Text>
          </View>
          {index < last ? (
            <PressableScale
              onPress={finish}
              feedback="select"
              accessibilityRole="button"
              accessibilityLabel="Skip introduction"
            >
              <GlassView tone="photo" style={styles.skip}>
                <Text style={[type.label, { color: '#fff' }]}>Skip</Text>
              </GlassView>
            </PressableScale>
          ) : null}
        </View>
      </View>

      {/* Controls */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
        {index < last ? (
          <View style={styles.controlsRow}>
            <Text
              style={[type.label, { color: 'rgba(255,255,255,0.85)' }]}
              accessibilityLabel={`Page ${index + 1} of ${slides.length}`}
            >
              <Text style={{ color: '#FFFFFF' }}>{String(index + 1).padStart(2, '0')}</Text>
              {`  /  ${String(slides.length).padStart(2, '0')}`}
            </Text>
            <ProgressRing scrollX={scrollX} width={width} count={slides.length} onPress={next} />
          </View>
        ) : (
          <Animated.View entering={riseIn()}>
            <PrimaryButton
              label="Start your journey"
              variant="accent"
              trailingIcon="arrow-forward"
              onPress={finish}
            />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

function SlidePage({
  slide,
  i,
  width,
  height,
  scrollX,
}: {
  slide: Slide;
  i: number;
  width: number;
  height: number;
  scrollX: SharedValue<number>;
}) {
  const insets = useSafeAreaInsets();
  const { type } = useTheme();
  const range = [(i - 1) * width, i * width, (i + 1) * width];

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(scrollX.value, range, [-width * 0.32, 0, width * 0.32], Extrapolation.CLAMP) },
      { scale: interpolate(scrollX.value, range, [1.12, 1, 1.12], Extrapolation.CLAMP) },
    ],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.value, range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollX.value, range, [26, 0, 26], Extrapolation.CLAMP) }],
  }));
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.value, range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(scrollX.value, range, [width * 0.35, 0, -width * 0.35], Extrapolation.CLAMP) },
      { scale: interpolate(scrollX.value, range, [0.9, 1, 0.9], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Animated.View aria-hidden style={[{ position: 'absolute', top: 0, bottom: 0, left: -width * 0.2, width: width * 1.4 }, imageStyle]}>
        <Image
          source={slide.image}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={250}
          accessible={false} alt=""
        />
      </Animated.View>
      <LinearGradient
        colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']}
        style={[styles.scrimTop, { height: insets.top + 150 }]}
        pointerEvents="none"
      />
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)', 'rgba(0,0,0,0.94)']}
        locations={[0, 0.45, 1]}
        style={[styles.scrimBottom, { height: height * 0.62 }]}
        pointerEvents="none"
      />

      <Animated.View style={[styles.overlay, { top: insets.top + 112 }, overlayStyle]} pointerEvents="none">
        {slide.overlay}
      </Animated.View>

      <Animated.View style={[styles.textBlock, { bottom: insets.bottom + 112 }, textStyle]}>
        <Text style={[type.overline, { color: 'rgba(255,255,255,0.86)' }]}>{slide.overline}</Text>
        <Text accessibilityRole="header" style={[type.hero, { color: '#fff', marginTop: 12 }]}>
          {slide.title}
        </Text>
        <Text style={[type.body, { color: 'rgba(255,255,255,0.86)', marginTop: 12, maxWidth: 360 }]}>
          {slide.body}
        </Text>
      </Animated.View>
    </View>
  );
}

function Segment({ i, width, scrollX }: { i: number; width: number; scrollX: SharedValue<number> }) {
  const fill = useAnimatedStyle(() => {
    const p = interpolate(scrollX.value, [(i - 1) * width, i * width], [0, 1], Extrapolation.CLAMP);
    return { width: `${p * 100}%` };
  });
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, fill]} />
    </View>
  );
}

function ProgressRing({
  scrollX,
  width,
  count,
  onPress,
}: {
  scrollX: SharedValue<number>;
  width: number;
  count: number;
  onPress: () => void;
}) {
  const size = 76;
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const animatedProps = useAnimatedProps(() => {
    const p = interpolate(scrollX.value, [0, (count - 1) * width], [1 / count, 1], Extrapolation.CLAMP);
    return { strokeDashoffset: c * (1 - p) };
  });

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.9}
      accessibilityRole="button"
      accessibilityLabel="Next"
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.22)" strokeWidth={3} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#FFFFFF"
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringInner}>
        <Ionicons name="arrow-forward" size={26} color={brand.ink} />
      </View>
    </PressableScale>
  );
}

/* ───────────────────────────── Feature overlays ───────────────────────────── */

function PlanOverlay() {
  const { type } = useTheme();
  return (
    <GlassView tone="photo" intensity={30} style={styles.glassCard}>
      <View style={styles.rowBetween}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={styles.pinBubble}>
            <Ionicons name="location" size={16} color="#FFFFFF" />
          </View>
          <View style={{ marginLeft: 12 }}>
            <Text style={[type.h3, { color: '#fff' }]}>Amalfi Coast</Text>
            <Text style={[type.caption, { color: 'rgba(255,255,255,0.8)' }]}>Jun 12 – 18 · 4 travelers</Text>
          </View>
        </View>
        <View style={styles.statusPill}>
          <View style={[styles.dot, { backgroundColor: '#FFFFFF' }]} />
          <Text style={[type.caption, { color: '#fff' }]}>Upcoming</Text>
        </View>
      </View>
      <View style={[styles.rowBetween, { marginTop: 16 }]}>
        <AvatarStack
          avatars={CREW_PRESETS.slice(0, 5).map((p) => p.avatar)}
          size={34}
          max={4}
          borderColor="rgba(40,40,44,1)"
        />
        <View style={styles.codePill}>
          <Ionicons name="key-outline" size={13} color={brand.obsidian} style={{ marginRight: 4 }} />
          <Text style={[type.caption, { color: brand.obsidian }]}>TWG-4821</Text>
        </View>
      </View>
    </GlassView>
  );
}

function SwipeOverlay() {
  const { type } = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[styles.swipeCard, { transform: [{ rotate: '-5deg' }] }]}>
        <Image source={images.swipe} style={styles.swipeImage} contentFit="cover" accessible={false} alt="" />
        <View style={{ padding: 16 }}>
          <Text style={[type.h3, { color: '#111214' }]}>Sunrise balloon ride</Text>
          <Text style={[type.caption, { color: '#5B6478' }]}>Cappadocia · 5:45 AM · $$</Text>
          <View style={[styles.rowBetween, { marginTop: 12 }]}>
            <View style={[styles.swipeBtn, { backgroundColor: '#ECEFF7' }]}>
              <Ionicons name="close" size={22} color="#111214" />
            </View>
            <View style={[styles.swipeBtn, { backgroundColor: brand.ink }]}>
              <Ionicons name="heart" size={20} color="#FFFFFF" />
            </View>
          </View>
        </View>
      </View>
      <LinearGradient colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.matchPill}>
        <Text style={{ fontSize: 14, marginRight: 8 }}>✨</Text>
        <Text style={[type.label, { color: brand.obsidian }]}>It’s a match · 4 of 4</Text>
      </LinearGradient>
    </View>
  );
}

function BudgetOverlay() {
  const { type } = useTheme();
  return (
    <GlassView tone="photo" intensity={30} style={styles.glassCard}>
      <Text style={[type.overline, { color: 'rgba(255,255,255,0.75)' }]}>Crew comfort zone</Text>
      <Text style={[type.h1, { color: '#fff', marginTop: 8 }]}>
        $40 – $65 <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.75)' }]}>/ day</Text>
      </Text>
      <View style={styles.meter}>
        <LinearGradient
          colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.08)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.meterZone} />
      </View>
      <View style={[styles.rowBetween, { marginTop: 12 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="lock-closed" size={14} color={brand.mint} style={{ marginRight: 8 }} />
          <Text style={[type.caption, { color: '#fff' }]}>Your limit stays private</Text>
        </View>
        <Text style={[type.caption, { color: 'rgba(255,255,255,0.75)' }]}>4 of 4 set</Text>
      </View>
    </GlassView>
  );
}

function StoryOverlay() {
  const { type } = useTheme();
  const frames = [images.homeHero, images.plan, images.swipe];
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ height: 196, width: 260 }}>
        {frames.map((src, i) => (
          <View
            key={i}
            style={[
              styles.storyFrame,
              {
                left: 22 + i * 62,
                top: i === 1 ? 0 : 16,
                zIndex: i === 1 ? 2 : 1,
                transform: [{ rotate: `${[-9, 0, 9][i]}deg` }],
              },
            ]}
          >
            <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
          </View>
        ))}
      </View>
      <Animated.View entering={riseIn(200)} style={styles.sharePill}>
        <Ionicons name="logo-instagram" size={16} color={brand.obsidian} style={{ marginRight: 8 }} />
        <Text style={[type.label, { color: brand.obsidian }]}>Share to Stories</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 24 },
  segments: { flexDirection: 'row', gap: 8 },
  segment: { flex: 1, height: 3.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  segmentFill: { height: '100%', backgroundColor: '#fff', borderRadius: 2 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  skip: { minHeight: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  scrimTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  scrimBottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  textBlock: { position: 'absolute', left: 24, right: 24 },
  overlay: { position: 'absolute', left: 24, right: 24 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ringInner: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    bottom: 10,
    borderRadius: 40,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassCard: { borderRadius: 26, padding: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pinBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: brand.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 8 },
  codePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  swipeCard: {
    width: 228,
    borderRadius: 26,
    backgroundColor: '#fff',
    overflow: 'hidden',
    boxShadow: '0px 24px 48px rgba(0,0,0,0.45)',
  },
  swipeImage: { width: '100%', height: 120 },
  swipeBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  matchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: -16,
    marginLeft: 120,
    boxShadow: '0px 10px 24px rgba(0,0,0,0.35)',
  },
  meter: { height: 14, borderRadius: 7, marginTop: 16, overflow: 'hidden' },
  meterZone: {
    position: 'absolute',
    left: '34%',
    width: '30%',
    top: 0,
    bottom: 0,
    borderRadius: 7,
    backgroundColor: brand.mint,
  },
  storyFrame: {
    position: 'absolute',
    width: 104,
    height: 176,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: '#fff',
    overflow: 'hidden',
    boxShadow: '0px 16px 30px rgba(0,0,0,0.45)',
  },
  sharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 4,
  },
});
