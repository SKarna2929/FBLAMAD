import { useEffect } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { DURATION, EASE } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { PressableScale } from './PressableScale';

interface Props {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  emoji?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  size?: 'sm' | 'md';
  /** 'tab' inside a tab bar, 'radio' when exactly one of a group can be on; otherwise a button. */
  role?: 'button' | 'tab' | 'radio';
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

const SELECT = { duration: DURATION.fast, easing: EASE };

/**
 * Filter / category pill. Selected = solid brand pill; otherwise a quiet grey pill.
 * The fill and the label cross-fade between the two states rather than snapping.
 * At least 44 pt tall and taller when text is larger, with hit slop that brings
 * the touch target up to 48 pt — or 56 pt with Bigger buttons.
 */
export function Chip({ label, selected = false, onPress, emoji, icon, size = 'md', role = 'button', accessibilityHint, style }: Props) {
  const { colors, type, isDark, highContrast, touch } = useTheme();
  // Unselected chips are a quiet grey pill on the white canvas.
  const restBg = isDark ? 'rgba(255,255,255,0.08)' : colors.surfaceRaised;
  const rim = isDark ? 'rgba(255,255,255,0.14)' : colors.border;
  const activeBg = colors.primary;
  const restFg = colors.text;
  const activeFg = colors.onPrimary;
  const height = Math.max(44, touch - 8);

  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, SELECT);
  }, [on, selected]);

  const fill = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(on.value, [0, 1], [restBg, activeBg]) }));
  const ink = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [restFg, activeFg]) }));
  const iconOn = useAnimatedStyle(() => ({ opacity: on.value }));
  const iconOff = useAnimatedStyle(() => ({ opacity: 1 - on.value }));

  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      feedback="select"
      scaleTo={0.94}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={role === 'radio' ? { checked: selected } : { selected }}
      aria-selected={role === 'tab' ? selected : undefined}
      aria-checked={role === 'radio' ? selected : undefined}
      hitSlop={Math.max(0, (touch - height) / 2)}
      style={[
        styles.base,
        {
          minHeight: height,
          paddingVertical: 8,
          paddingHorizontal: size === 'sm' ? 12 : 16,
          borderWidth: highContrast && !selected ? 1.5 : selected ? 0 : 1,
          borderColor: highContrast ? colors.outline : rim,
        },
        style,
      ]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fill, fill]} />
      {emoji ? <Text style={[styles.lead, type.label]}>{emoji}</Text> : null}
      {icon ? (
        <View style={styles.lead}>
          <Animated.View style={iconOff}>
            <Ionicons name={icon} size={16} color={restFg} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, iconOn]}>
            <Ionicons name={icon} size={16} color={activeFg} />
          </Animated.View>
        </View>
      ) : null}
      <Animated.Text style={[size === 'sm' ? type.caption : type.label, styles.label, ink]} numberOfLines={2}>
        {label}
      </Animated.Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', borderRadius: 999 },
  fill: { borderRadius: 999 },
  lead: { marginRight: 8 },
  label: { flexShrink: 1 },
});
