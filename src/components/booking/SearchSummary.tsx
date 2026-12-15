import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';
import { PressableScale } from '../PressableScale';

/**
 * The single, compact search header: what is being searched in two short lines, inside one
 * rounded field. Tapping it opens the full search, one step at a time, instead of showing every
 * field at once. `right` holds an optional extra button (e.g. filters) beside it.
 */
export function SearchSummary({
  title,
  detail,
  icon = 'search',
  onPress,
  hint,
  right,
}: {
  title: string;
  detail?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  hint: string;
  right?: ReactNode;
}) {
  const { colors, type, highContrast, touch } = useTheme();
  return (
    <View style={styles.row}>
      <PressableScale
        onPress={onPress}
        scaleTo={0.99}
        feedback="select"
        accessibilityRole="button"
        accessibilityLabel={detail ? `${title}. ${detail}` : title}
        accessibilityHint={hint}
        style={[
          styles.field,
          {
            minHeight: Math.max(56, touch + 8),
            backgroundColor: colors.surface,
            borderColor: highContrast ? colors.outline : colors.border,
            borderWidth: highContrast ? 1.5 : 1,
          },
        ]}
      >
        <Ionicons name={icon} size={20} color={colors.text} style={{ marginRight: 12 }} />
        <View style={{ flex: 1 }}>
          <Text style={[type.label, { color: colors.text }]} numberOfLines={2}>
            {title}
          </Text>
          {detail ? (
            <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]} numberOfLines={2}>
              {detail}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {right ? <View style={{ marginLeft: 8 }}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 8 },
});
