import { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { haptic } from '@/services/haptics';
import { GLIDE, INSTANT } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';

interface Option<T extends string> {
  id: T;
  label: string;
  emoji?: string;
}

interface Props<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (id: T) => void;
  accessibilityLabel: string;
}

/** Pill segmented control with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel }: Props<T>) {
  const { colors, type, highContrast } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  const thumbW = width > 0 ? (width - 8) / options.length : 0;
  // Plain data, so it is safe to read on the UI thread below.
  const glide = useCalmMotion() ? INSTANT : GLIDE;

  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: withTiming(index * thumbW, glide) }],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.surfaceSunken, borderColor: highContrast ? colors.outline : 'transparent' }]}
    >
      {thumbW > 0 ? (
        <Animated.View
          style={[
            styles.thumb,
            {
              width: thumbW,
              backgroundColor: colors.primary,
            },
            thumb,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              if (!selected) haptic.select();
              onChange(o.id);
            }}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            style={styles.option}
          >
            {o.emoji ? <Text style={styles.emoji}>{o.emoji}</Text> : null}
            <Text
              style={[
                type.label,
                { color: selected ? colors.onPrimary : colors.subtle },
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 4,
    borderWidth: 1.5,
  },
  thumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 999 },
  option: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 15, marginRight: 8 },
});
