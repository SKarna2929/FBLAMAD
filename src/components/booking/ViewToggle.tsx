import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';
import { PressableScale } from '../PressableScale';

export type ResultsView = 'list' | 'map';

const OPTIONS: { id: ResultsView; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'list', label: 'List', icon: 'list' },
  { id: 'map', label: 'Map', icon: 'map-outline' },
];

/**
 * The floating List / Map switch at the bottom of the results. A small espresso pill; the current view
 * is a white segment with its name, so it reads without relying on colour.
 */
export function ViewToggle({ value, onChange }: { value: ResultsView; onChange: (v: ResultsView) => void }) {
  const { colors, type, touch, shadows } = useTheme();
  const h = Math.max(48, touch);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Show results as" style={[styles.bar, { backgroundColor: colors.primary, minHeight: h + 8, borderRadius: (h + 8) / 2, boxShadow: shadows.float }]}>
      {OPTIONS.map((o) => {
        const on = o.id === value;
        const fg = on ? colors.onPill : colors.onPrimary;
        return (
          <PressableScale
            key={o.id}
            onPress={() => onChange(o.id)}
            feedback="select"
            scaleTo={0.96}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            aria-checked={on}
            style={[styles.option, { minHeight: h, borderRadius: h / 2, backgroundColor: on ? colors.pill : 'transparent' }]}
          >
            <Ionicons name={o.icon} size={18} color={fg} style={{ marginRight: 8 }} />
            <Text style={[type.label, { color: fg }]} maxFontSizeMultiplier={1.4}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', padding: 4, alignSelf: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
});
