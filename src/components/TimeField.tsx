import { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { formatTime, minToTime, timeToMin } from '@/logic/dates';
import { useTheme } from '@/theme/theme';
import { PressableScale } from './PressableScale';
import { PrimaryButton } from './PrimaryButton';
import { Sheet } from './Sheet';

const HOURS = Array.from({ length: 19 }, (_, i) => i + 5); // 05:00 – 23:00
const MINUTES = [0, 15, 30, 45];

/** Tappable time field that opens an hour grid + quarter-hour picker (no native picker needed). */
export function TimeField({ label, value, onChange }: { label: string; value: string | null; onChange: (t: string) => void }) {
  const { colors, type, radii, touch } = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? '09:00');
  const h = Math.floor(timeToMin(draft) / 60);
  const m = timeToMin(draft) % 60;
  const pick = (hour: number, min: number) => setDraft(minToTime(hour * 60 + min));
  const chip = (key: string, text: string, selected: boolean, onPress: () => void, wide = false) => (
    <PressableScale
      key={key}
      onPress={onPress}
      feedback="select"
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={text}
      style={{
        width: wide ? undefined : '23%',
        flex: wide ? 1 : undefined,
        minHeight: touch,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? (colors.primary) : colors.surfaceRaised,
      }}
    >
      <Text style={[type.label, { color: selected ? (colors.onPrimary) : colors.text }]}>{text}</Text>
    </PressableScale>
  );

  return (
    <>
      <PressableScale
        onPress={() => {
          setDraft(value ?? '09:00');
          setOpen(true);
        }}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatTime(value) : 'not set'}`}
        accessibilityHint="Opens a time picker"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 58,
          paddingHorizontal: 16,
          borderRadius: radii.lg,
          borderWidth: 1.5,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          marginBottom: 16,
        }}
      >
        <Ionicons name="time-outline" size={20} color={colors.subtle} style={{ marginRight: 12 }} />
        <View style={{ flex: 1 }}>
          <Text style={[type.caption, { color: colors.subtle }]}>{label}</Text>
          <Text style={[type.body, { color: colors.text }]}>{value ? formatTime(value) : 'Pick a time'}</Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.subtle} />
      </PressableScale>
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        subtitle={formatTime(draft)}
        footer={
          <PrimaryButton
            label={`Set ${formatTime(draft)}`}
            icon="checkmark"
            onPress={() => {
              onChange(draft);
              setOpen(false);
            }}
          />
        }
      >
        <Text style={[type.overline, { color: colors.subtle, marginBottom: 8 }]}>Hour</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
          {HOURS.map((hour) => chip(`h${hour}`, formatTime(minToTime(hour * 60)).replace(':00', ''), hour === h, () => pick(hour, m)))}
          {/* spacer to keep the last row left-aligned */}
          <View style={{ width: '23%' }} />
        </View>
        <Text style={[type.overline, { color: colors.subtle, marginTop: 16, marginBottom: 8 }]}>Minutes</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>{MINUTES.map((min) => chip(`m${min}`, `:${String(min).padStart(2, '0')}`, min === m, () => pick(h, min), true))}</View>
      </Sheet>
    </>
  );
}
