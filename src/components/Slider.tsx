import { useRef, useState } from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';

import { haptic } from '@/services/haptics';
import { useTheme } from '@/theme/theme';

const THUMB = 32;

interface Props {
  value: number;
  max: number;
  /** Turns a position (0…1) into an allowed value. */
  snap: (fraction: number, max: number) => number;
  step: number;
  onChange: (value: number) => void;
  accessibilityLabel: string;
  /** The value as a screen reader should say it. */
  spoken: string;
}

/**
 * Drag anywhere along the track. Uses React Native's own touch system rather than a gesture
 * library, so it also works inside a sheet (a separate native window on Android).
 */
export function Slider({ value, max, snap, step, onChange, accessibilityLabel, spoken }: Props) {
  const { colors, touch } = useTheme();
  const [width, setWidth] = useState(0);
  const from = useRef({ page: 0, local: 0 });
  const travel = Math.max(1, width - THUMB);
  const left = Math.min(1, Math.max(0, value / max)) * travel;

  const change = (next: number) => {
    if (next === value) return;
    haptic.select();
    onChange(next);
  };
  const moveTo = (local: number) => change(snap((local - THUMB / 2) / travel, max));
  const grant = (e: GestureResponderEvent) => {
    from.current = { page: e.nativeEvent.pageX, local: e.nativeEvent.locationX };
    moveTo(e.nativeEvent.locationX);
  };
  const nudge = (by: number) => change(snap((value + by) / max, max));

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max, now: value, text: spoken }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? step : -step)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={grant}
      onResponderMove={(e) => moveTo(from.current.local + e.nativeEvent.pageX - from.current.page)}
      style={[styles.area, { height: touch }]}
    >
      <View pointerEvents="none" style={[styles.track, { backgroundColor: colors.surfaceSunken }]}>
        <View style={[styles.fill, { width: left + THUMB / 2, backgroundColor: colors.primary }]} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left, backgroundColor: colors.surface, borderColor: colors.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  area: { justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 2, boxShadow: '0px 2px 8px rgba(30, 22, 14, 0.22)' },
});
