import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';
import { PressableScale } from './PressableScale';

export interface ListRowProps {
  icon?: keyof typeof Ionicons.glyphMap;
  emoji?: string;
  left?: ReactNode;
  label: string;
  sublabel?: string;
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  accessibilityHint?: string;
}

/** Settings-style row. Whole row is the touch target; chevron marks navigation. */
export function ListRow({ icon, emoji, left, label, sublabel, value, right, onPress, danger, accessibilityHint }: ListRowProps) {
  const { colors, type, touch } = useTheme();
  const fg = danger ? colors.danger : colors.text;
  const content = (
    <View style={[styles.row, { minHeight: touch + 12 }]}>
      {left ??
        (icon || emoji ? (
          <View style={[styles.icon, { backgroundColor: danger ? colors.dangerSoft : colors.surfaceRaised }]}>
            {emoji ? <Text style={{ fontSize: 17 }}>{emoji}</Text> : <Ionicons name={icon!} size={18} color={fg} />}
          </View>
        ) : null)}
      <View style={{ flex: 1, marginLeft: left || icon || emoji ? 12 : 0 }}>
        <Text style={[type.body, { color: fg }]}>{label}</Text>
        {sublabel ? <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>{sublabel}</Text> : null}
      </View>
      {value ? (
        <Text style={[type.bodySm, { color: colors.subtle, maxWidth: '50%', marginLeft: 8 }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right}
      {onPress && !right && !danger ? <Ionicons name="chevron-forward" size={18} color={colors.subtle} style={{ marginLeft: 8 }} /> : null}
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={[label, sublabel, value].filter(Boolean).join(', ')}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={[label, sublabel, value].filter(Boolean).join(', ')} accessibilityHint={accessibilityHint}>
      {content}
    </PressableScale>
  );
}

export function Divider({ inset = 64 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, marginLeft: inset, backgroundColor: colors.border }} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
