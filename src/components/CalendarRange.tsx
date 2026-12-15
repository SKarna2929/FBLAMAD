import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { addDays, diffDays, formatRange } from '@/logic/dates';
import { useTheme } from '@/theme/theme';
import { IconButton } from './IconButton';
import { PressableScale } from './PressableScale';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Month-grid range picker: tap a start day, then an end day. Past days are disabled. Each day
 * cell is a full touch target and announces its date and selection state.
 */
export function CalendarRange({
  start,
  end,
  onChange,
  minDay,
}: {
  start: string | null;
  end: string | null;
  onChange: (start: string | null, end: string | null) => void;
  minDay: string;
}) {
  const { colors, type, isDark, touch } = useTheme();
  const anchor = start ?? minDay;
  const [ym, setYm] = useState<[number, number]>(() => [Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)) - 1]);
  const [y, m] = ym;
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const lead = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => addDays(first, i))];
  while (cells.length % 7 !== 0) cells.push(null);

  const shift = (delta: number) => setYm(([yy, mm]) => {
    const t = mm + delta;
    return [yy + Math.floor(t / 12), ((t % 12) + 12) % 12];
  });

  const tap = (day: string) => {
    if (!start || (start && end) || day < start) onChange(day, null);
    else onChange(start, day);
  };

  const accentBg = colors.primary;
  const accentFg = colors.onPrimary;
  const canPrev = first > minDay.slice(0, 8) + '01';

  return (
    <View>
      <View style={styles.head}>
        <IconButton icon="chevron-back" accessibilityLabel="Previous month" onPress={() => shift(-1)} disabled={!canPrev} size={40} />
        <Text accessibilityRole="header" style={[type.h3, { color: colors.text }]}>
          {MONTHS[m]} {y}
        </Text>
        <IconButton icon="chevron-forward" accessibilityLabel="Next month" onPress={() => shift(1)} size={40} />
      </View>
      <View style={styles.row}>
        {WD.map((d, i) => (
          <Text key={i} style={[type.caption, styles.cell, { color: colors.subtle, textAlign: 'center' }]} accessibilityElementsHidden>
            {d}
          </Text>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={styles.row}>
          {cells.slice(r * 7, r * 7 + 7).map((day, i) => {
            if (!day) return <View key={i} style={styles.cell} />;
            const disabled = day < minDay;
            const isStart = day === start;
            const isEnd = day === end;
            const inRange = !!start && !!end && day > start && day < end;
            const selected = isStart || isEnd;
            return (
              <View key={day} style={[styles.cell, inRange && { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : colors.surfaceRaised }]}>
                <PressableScale
                  onPress={() => tap(day)}
                  disabled={disabled}
                  feedback="select"
                  accessibilityRole="button"
                  accessibilityLabel={`${MONTHS[m]} ${Number(day.slice(8))}${isStart ? ', trip start' : ''}${isEnd ? ', trip end' : ''}${inRange ? ', in trip' : ''}`}
                  accessibilityState={{ selected, disabled }}
                  style={{
                    height: Math.max(40, touch - 6),
                    borderRadius: 999,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? accentBg : 'transparent',
                  }}
                >
                  <Text style={[type.label, { color: selected ? accentFg : disabled ? colors.muted : colors.text }]}>{Number(day.slice(8))}</Text>
                </PressableScale>
              </View>
            );
          })}
        </View>
      ))}
      <Text style={[type.bodySm, { color: colors.subtle, marginTop: 12, textAlign: 'center' }]} accessibilityLiveRegion="polite">
        {start && end ? `${formatRange(start, end)} · ${diffDays(start, end) + 1} days` : start ? 'Now tap the last day' : 'Tap the first day of the trip'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  row: { flexDirection: 'row' },
  cell: { flex: 1, paddingVertical: 2, justifyContent: 'center' },
});
