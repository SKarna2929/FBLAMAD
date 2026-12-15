import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { bubbleFor } from '@/logic/avatar';
import { MAX_VIBES, PACES, paceFor, toggleVibe, VibeOption, VIBES } from '@/logic/vibes';
import type { TravelPace, TravelVibeId } from '@/models';
import { haptic } from '@/services/haptics';
import { DURATION, EASE, smooth } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { InlineError } from './InlineError';
import { PressableScale } from './PressableScale';
import { Segmented } from './Segmented';

interface Props {
  vibes: TravelVibeId[];
  onChangeVibes: (v: TravelVibeId[]) => void;
  pace: TravelPace;
  onChangePace: (p: TravelPace) => void;
}

export function VibePicker({ vibes, onChangeVibes, pace, onChangePace }: Props) {
  const { colors, type } = useTheme();
  const [limitHit, setLimitHit] = useState(false);

  const toggle = (id: TravelVibeId) => {
    const next = toggleVibe(vibes, id);
    if (next === vibes) {
      haptic.warn();
      setLimitHit(true);
      return false;
    }
    setLimitHit(false);
    haptic.select();
    onChangeVibes(next);
    return true;
  };

  return (
    <View>
      <View style={styles.counterRow}>
        <Text style={[type.overline, { color: colors.subtle }]}>Pick up to {MAX_VIBES}</Text>
        <View
          accessible
          accessibilityLabel={`${vibes.length} of ${MAX_VIBES} vibes picked`}
          style={[styles.counter, { backgroundColor: colors.primary }]}
        >
          {Array.from({ length: MAX_VIBES }, (_, i) => (
            <View
              key={i}
              style={[
                styles.counterDot,
                {
                  backgroundColor: colors.onPrimary,
                  opacity: i < vibes.length ? 1 : 0.25,
                },
              ]}
            />
          ))}
          <Text style={[type.caption, { color: colors.onPrimary, marginLeft: 4 }]}>
            {vibes.length}/{MAX_VIBES}
          </Text>
        </View>
      </View>

      {limitHit ? (
        <InlineError tone="info" message={`You can pick up to ${MAX_VIBES}. Tap one you’ve picked to swap it out.`} />
      ) : null}

      <View style={styles.grid}>
        {VIBES.map((v) => (
          <VibeCard key={v.id} vibe={v} selected={vibes.includes(v.id)} onToggle={() => toggle(v.id)} />
        ))}
      </View>

      <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 12 }]}>Trip pace</Text>
      <Segmented
        options={PACES.map((p) => ({ id: p.id, label: p.label, emoji: p.emoji }))}
        value={pace}
        onChange={onChangePace}
        accessibilityLabel="Trip pace"
      />
      <Text style={[type.bodySm, { color: colors.subtle, marginTop: 12, textAlign: 'center' }]}>
        {paceFor(pace).blurb}
      </Text>
    </View>
  );
}

function VibeCard({ vibe, selected, onToggle }: { vibe: VibeOption; selected: boolean; onToggle: () => boolean }) {
  const { colors, type, isDark } = useTheme();
  const shake = useSharedValue(0);
  const [c0, c1] = bubbleFor(vibe.bubble).colors;
  const strong = colors.accent;

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const press = () => {
    if (!onToggle()) {
      // "Limit reached": one soft nudge and back — no shaking.
      shake.set(withSequence(withTiming(-5, { duration: DURATION.fast, easing: EASE }), withTiming(0, smooth())));
    }
  };

  return (
    <Animated.View style={[styles.cell, style]}>
      <PressableScale
        onPress={press}
        feedback="none"
        scaleTo={0.95}
        accessibilityRole="checkbox"
        accessibilityLabel={`${vibe.label}. ${vibe.blurb}`}
        accessibilityState={{ checked: selected }}
        aria-checked={selected}
        style={[
          styles.card,
          {
            backgroundColor: selected ? (isDark ? colors.surfaceRaised : colors.surface) : colors.surface,
            borderColor: selected ? strong : colors.border,
            boxShadow: selected
              ? isDark
                ? '0px 0px 0px 3px rgba(28,29,33,0.12)'
                : '0px 10px 24px rgba(58,45,74,0.14)'
              : undefined,
          },
        ]}
      >
        <LinearGradient colors={[c0, c1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.emojiBubble}>
          <Text style={styles.emoji}>{vibe.emoji}</Text>
        </LinearGradient>
        <Text style={[type.h3, { color: colors.text, marginTop: 12 }]} numberOfLines={1}>
          {vibe.label}
        </Text>
        <Text style={[type.caption, { color: colors.subtle, marginTop: 4 }]} numberOfLines={2}>
          {vibe.blurb}
        </Text>
        <View
          style={[
            styles.check,
            selected
              ? { backgroundColor: strong, borderColor: strong }
              : { backgroundColor: 'transparent', borderColor: colors.outline },
          ]}
        >
          {selected ? (
            <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
          ) : null}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  counterDot: { width: 7, height: 7, borderRadius: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  cell: { width: '50%', padding: 8 },
  card: { borderRadius: 24, borderWidth: 1.5, padding: 16, minHeight: 148 },
  emojiBubble: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24 },
  check: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
