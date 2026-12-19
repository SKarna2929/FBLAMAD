import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';

interface Props {
  title: string;
  subtitle?: string | null;
  /** Why the AI thinks so, or other detail. */
  note?: string | null;
  warning?: string | null;
  imageUrl?: string | null;
  emoji?: string;
  checked: boolean;
  /** False shows the row greyed out, without a checkbox. */
  enabled?: boolean;
  onToggle: () => void;
}

/** One thing an import found: tick it to add it. */
export function ImportResultCard({ title, subtitle, note, warning, imageUrl, emoji = '📍', checked, enabled = true, onToggle }: Props) {
  const { colors, type, radii } = useTheme();
  return (
    <Pressable
      onPress={enabled ? onToggle : undefined}
      disabled={!enabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !enabled }}
      aria-checked={checked}
      accessibilityLabel={[title, subtitle, warning].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: checked ? colors.accent : colors.border,
          borderRadius: radii.lg,
          opacity: !enabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[styles.thumb, { backgroundColor: colors.surfaceRaised, borderRadius: radii.md }]}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} alt="" />
        ) : (
          <Text style={{ fontSize: 24 }} accessible={false}>
            {emoji}
          </Text>
        )}
      </View>
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text style={[type.label, { color: colors.text }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {note ? (
          <Text style={[type.caption, { color: colors.subtle, marginTop: 4 }]} numberOfLines={2}>
            {note}
          </Text>
        ) : null}
        {warning ? (
          <View style={[styles.warn, { backgroundColor: colors.warningSoft, borderRadius: radii.sm }]}>
            <Ionicons name="alert-circle-outline" size={13} color={colors.warning} />
            <Text style={[type.caption, { color: colors.warning, marginLeft: 4 }]}>{warning}</Text>
          </View>
        ) : null}
      </View>
      {enabled ? (
        <View style={[styles.box, { borderColor: checked ? colors.accent : colors.outline, backgroundColor: checked ? colors.accent : 'transparent' }]}>
          {checked ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: 12, borderWidth: 1, marginBottom: 10 },
  thumb: { width: 56, height: 56, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  warn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, marginTop: 6 },
  box: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
