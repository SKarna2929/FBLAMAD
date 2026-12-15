import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptic } from '@/services/haptics';
import { DURATION, EASE } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';

/**
 * One setting you can turn on or off. The whole row is the switch — not just the little toggle —
 * so it's easy to hit, and a screen reader hears one thing: the name, what it does, and "on" or
 * "off". On is shown by the knob's position and a check mark, not by colour alone.
 */
export function SettingSwitch({
  icon,
  title,
  body,
  value,
  onChange,
  disabled = false,
  note,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** Why it can't be changed right now, e.g. "On while Easy mode is on". */
  note?: string;
}) {
  const { colors, type, touch } = useTheme();
  const calm = useCalmMotion();
  const knob = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    knob.value = withTiming(value ? 1 : 0, { duration: calm ? 0 : DURATION.fast, easing: EASE });
  }, [knob, value, calm]);
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: knob.value * 20 }] }));

  const toggle = () => {
    if (disabled) return;
    haptic.select();
    onChange(!value);
  };

  return (
    <Pressable
      onPress={toggle}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={note ? `${body} ${note}.` : body}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      style={({ pressed }) => [styles.row, { minHeight: touch + 16 }, pressed && !disabled && { backgroundColor: colors.surfaceRaised }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.surfaceRaised }]}>
        <Ionicons name={icon} size={20} color={colors.text} />
      </View>
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text style={[type.h3, { color: colors.text }]}>{title}</Text>
        <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>{body}</Text>
        {note ? <Text style={[type.caption, { color: colors.text, marginTop: 4 }]}>{note}</Text> : null}
      </View>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={[styles.track, { backgroundColor: value ? colors.primary : colors.surfaceSunken, borderColor: value ? colors.primary : colors.outline, opacity: disabled ? 0.55 : 1 }]}
      >
        <Animated.View style={[styles.knob, { backgroundColor: value ? colors.onPrimary : colors.surface, borderColor: value ? 'transparent' : colors.outline }, knobStyle]}>
          {value ? <Ionicons name="checkmark" size={14} color={colors.primary} /> : null}
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  track: { width: 52, height: 32, borderRadius: 16, borderWidth: 1.5, padding: 2, justifyContent: 'center' },
  knob: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
