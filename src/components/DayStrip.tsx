import { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, ScrollView, ScrollViewInstance, Text, View } from 'react-native';

import { daysInRange, diffDays, formatDay, weekday } from '@/logic/dates';
import { useTheme } from '@/theme/theme';
import { PressableScale } from './PressableScale';

const PAD = 4;

/**
 * Day picker for a trip: one rounded track holding a date pill per day ("Nov 15"), three in view
 * at a time and scrollable when the trip is longer. The chosen day is a solid black pill; today
 * carries a dot so it is always easy to find.
 */
export function DayStrip({
  start,
  end,
  value,
  onChange,
  today,
  extra,
}: {
  start: string;
  end: string;
  value: string | null;
  onChange: (day: string) => void;
  today?: string;
  /** Optional extra pill before the days (e.g. "Ideas"). */
  extra?: { label: string; selected: boolean; onPress: () => void };
}) {
  const { colors, type, highContrast, touch } = useTheme();
  const days = daysInRange(start, end);
  const scroll = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const count = days.length + (extra ? 1 : 0);
  // Three pills fill the track; shorter trips share it equally.
  const pillW = width > 0 ? (width - PAD * 2) / Math.min(3, Math.max(1, count)) : 0;
  const index = value ? days.indexOf(value) + (extra ? 1 : 0) : 0;

  // Keep the chosen day in view (centred where possible) when the strip first lays out or the day changes.
  useEffect(() => {
    if (pillW > 0 && index >= 0) scroll.current?.scrollTo({ x: Math.max(0, (index - 1) * pillW), animated: true });
  }, [index, pillW]);

  const pill = (key: string, label: string, selected: boolean, onPress: () => void, a11y: string, dot = false) => (
    <PressableScale
      key={key}
      onPress={onPress}
      feedback="select"
      scaleTo={0.96}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      style={{ width: pillW, minHeight: touch, paddingVertical: 4, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.primary : 'transparent' }}
    >
      <Text style={[type.label, { color: selected ? colors.onPrimary : colors.text }]} numberOfLines={1}>
        {label}
      </Text>
      {dot ? <View style={{ position: 'absolute', bottom: 6, width: 4, height: 4, borderRadius: 2, backgroundColor: selected ? colors.onPrimary : colors.text }} /> : null}
    </PressableScale>
  );

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ padding: PAD, borderRadius: 28, backgroundColor: colors.surfaceRaised, borderWidth: highContrast ? 1.5 : 1, borderColor: highContrast ? colors.outline : colors.border }}
    >
      {pillW > 0 ? (
        <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} style={{ borderRadius: 24 }}>
          {extra ? pill('extra', extra.label, extra.selected, extra.onPress, extra.label) : null}
          {days.map((d) => {
            const n = diffDays(start, d) + 1;
            const isToday = d === today;
            return pill(d, formatDay(d), d === value && !extra?.selected, () => onChange(d), `Day ${n}, ${weekday(d)} ${formatDay(d)}${isToday ? ', today' : ''}`, isToday);
          })}
        </ScrollView>
      ) : (
        <View style={{ height: touch }} />
      )}
    </View>
  );
}
