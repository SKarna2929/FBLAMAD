import { Text, View } from 'react-native';

import { useTheme } from '@/theme/theme';
import { IconButton } from './IconButton';

/** − value + control. Big targets, the value is announced as an adjustable control. */
export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step,
  format = String,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
}) {
  const { colors, type, touch } = useTheme();
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: format(value) }}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={format(value)}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}
    >
      <Text style={[type.body, { color: colors.text, flex: 1 }]}>{label}</Text>
      <IconButton icon="remove" accessibilityLabel={`Less ${label}`} onPress={() => set(value - step)} disabled={value <= min} size={touch - 4} />
      <Text style={[type.h3, { color: colors.text, minWidth: 92, textAlign: 'center' }]}>{format(value)}</Text>
      <IconButton icon="add" accessibilityLabel={`More ${label}`} onPress={() => set(value + step)} disabled={value >= max} size={touch - 4} />
    </View>
  );
}
