import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Extrapolation, interpolate, SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/PressableScale';
import { TourTarget } from '@/components/tour/TourTarget';
import { TripPickerSheet } from '@/components/TripSwitcher';
import type { TripCardId } from '@/logic/tripCards';
import type { Trip } from '@/models';
import { stageFor } from '@/theme/metals';
import { useTheme } from '@/theme/theme';
import { CARD_LOOK, MiniCard } from './MetalCard';

const BAR = 64;

export function useBudgetHeaderHeight(): number {
  const insets = useSafeAreaInsets();
  const { textScale } = useTheme();
  return insets.top + Math.round(BAR * textScale);
}

interface Props {
  trip: Trip;
  front: TripCardId;
  /** 0 with the cards showing, 1 once they've scrolled up behind the header. */
  tucked: SharedValue<number>;
  onCard: () => void;
  onAdd: () => void;
}

/** Stays put while the page scrolls. As the big card slides under it, a small one takes its seat. */
export function BudgetHeader({ trip, front, tucked, onCard, onAdd }: Props) {
  const { type, isDark, touch } = useTheme();
  const insets = useSafeAreaInsets();
  const height = useBudgetHeaderHeight();
  const [picking, setPicking] = useState(false);
  const stage = stageFor(isDark);

  const seat = useAnimatedStyle(() => {
    const t = interpolate(tucked.value, [0.55, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: t, transform: [{ translateY: (1 - t) * 30 }, { scale: 1.7 - 0.7 * t }], pointerEvents: t > 0.5 ? 'auto' : 'none' };
  });

  return (
    <View style={[styles.bar, { height, paddingTop: insets.top, backgroundColor: stage.fill[0] }]}>
      <PressableScale
        onPress={() => setPicking(true)}
        scaleTo={0.97}
        feedback="select"
        accessibilityRole="button"
        accessibilityLabel={`Budgeting. Showing ${trip.name}. Double tap to switch trips.`}
        style={styles.title}
      >
        <Text style={[type.h1, { color: stage.ink }]} numberOfLines={1}>
          Budgeting
        </Text>
        <View style={styles.trip}>
          <Text style={[type.caption, { color: stage.subtle, flexShrink: 1 }]} numberOfLines={1}>
            {trip.name}
          </Text>
          <Ionicons name="chevron-down" size={14} color={stage.subtle} style={{ marginLeft: 4 }} />
        </View>
      </PressableScale>
      <Animated.View style={[styles.seat, seat]}>
        <PressableScale onPress={onCard} feedback="select" accessibilityRole="button" accessibilityLabel={`${CARD_LOOK[front].label} card. Back to the top.`} style={[styles.mini, { minHeight: touch }]}>
          <MiniCard id={front} />
        </PressableScale>
      </Animated.View>
      <TourTarget id="budget.add">
        <PressableScale onPress={onAdd} scaleTo={0.92} accessibilityRole="button" accessibilityLabel="Add an expense" style={[styles.add, { width: touch, height: touch, borderRadius: touch / 2, backgroundColor: stage.ink }]}>
          <Ionicons name="add" size={24} color={stage.fill[1]} />
        </PressableScale>
      </TourTarget>
      <TripPickerSheet visible={picking} onClose={() => setPicking(false)} currentId={trip.id} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  title: { flex: 1, minHeight: 48, justifyContent: 'center' },
  trip: { flexDirection: 'row', alignItems: 'center' },
  seat: { marginHorizontal: 12 },
  mini: { justifyContent: 'center' },
  add: { alignItems: 'center', justifyContent: 'center' },
});
