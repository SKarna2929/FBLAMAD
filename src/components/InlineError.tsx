import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';

interface Props {
  message: string;
  tone?: 'error' | 'info' | 'success';
}

/**
 * Inline status banner. `accessibilityLiveRegion` makes TalkBack announce it as soon as it
 * appears; iOS VoiceOver reads it on focus. Icon + text, never color alone.
 */
export function InlineError({ message, tone = 'error' }: Props) {
  const { colors, type, radii } = useTheme();
  const map = {
    error: { fg: colors.danger, bg: colors.dangerSoft, icon: 'alert-circle' as const },
    info: { fg: colors.text, bg: colors.accentSoft, icon: 'information-circle' as const },
    success: { fg: colors.success, bg: colors.successSoft, icon: 'checkmark-circle' as const },
  }[tone];

  return (
    <View
      accessible
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={[styles.box, { backgroundColor: map.bg, borderRadius: radii.md }]}
    >
      <Ionicons name={map.icon} size={18} color={map.fg} style={{ marginRight: 12, marginTop: 1 }} />
      <Text style={[type.bodySm, { color: map.fg, flex: 1 }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', padding: 12, marginBottom: 12 },
});
