import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuthStore } from '@/stores/authStore';
import { useTheme } from '@/theme/theme';

/** Tells the user (and judges) where data lives while the app runs in Demo mode. */
export function DemoBadge({ compact = false }: { compact?: boolean }) {
  const { colors, type } = useTheme();
  const mode = useAuthStore((s) => s.mode);
  if (mode !== 'demo') return null;

  return (
    <View
      accessible
      accessibilityLabel="Demo mode. Your account and profile are saved only on this device."
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: colors.surfaceRaised,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <Ionicons name="phone-portrait-outline" size={13} color={colors.subtle} style={{ marginRight: 8 }} />
      <Text style={[type.caption, { color: colors.subtle }]}>
        {compact ? 'Demo mode' : 'Demo mode · saved on this device'}
      </Text>
    </View>
  );
}
