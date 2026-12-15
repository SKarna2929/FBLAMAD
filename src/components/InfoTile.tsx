import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';

/** Label + value tile (check-in / check-out, confirmation code, totals). */
export function InfoTile({
  label,
  value,
  icon,
  accent = false,
  style,
}: {
  label: string;
  value: string;
  icon?: keyof typeof Ionicons.glyphMap;
  accent?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, type, radii } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[{ flex: 1, padding: 16, borderRadius: radii.md, backgroundColor: colors.surfaceRaised, minHeight: 74 }, style]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {icon ? <Ionicons name={icon} size={14} color={colors.subtle} style={{ marginRight: 8 }} /> : null}
        <Text style={[type.caption, { color: colors.subtle }]}>{label}</Text>
      </View>
      <Text style={[type.h3, { color: accent ? colors.accentText : colors.text, marginTop: 8 }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}
