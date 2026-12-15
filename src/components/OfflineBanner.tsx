import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useDataStore } from '@/data/session';
import { useTheme } from '@/theme/theme';

/**
 * Sync status in words, never just a grey dot: "Offline — 2 changes waiting".
 * Nothing in the app waits on the network; this only says what's still to upload.
 */
export function OfflineBanner() {
  const { colors, type } = useTheme();
  const online = useDataStore((s) => s.online);
  const pending = useDataStore((s) => s.pending);
  const mode = useDataStore((s) => s.mode);

  let text: string | null = null;
  let icon: 'cloud-offline-outline' | 'sync-outline' = 'cloud-offline-outline';
  if (!online) {
    text =
      mode === 'demo'
        ? 'Offline — everything still works on this phone'
        : pending > 0
          ? `Offline — ${pending} ${pending === 1 ? 'change' : 'changes'} waiting`
          : 'Offline — showing what’s saved on this phone';
  } else if (mode === 'cloud' && pending > 0) {
    text = `Syncing ${pending} ${pending === 1 ? 'change' : 'changes'}…`;
    icon = 'sync-outline';
  }
  if (!text) return null;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'stretch',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 16,
        marginTop: 12,
        backgroundColor: online ? colors.surfaceRaised : colors.dangerSoft,
        borderWidth: 1,
        borderColor: online ? colors.border : colors.danger,
      }}
    >
      <Ionicons name={icon} size={18} color={online ? colors.text : colors.danger} style={{ marginRight: 12 }} />
      <Text style={[type.label, { color: online ? colors.text : colors.danger, flex: 1 }]}>{text}</Text>
    </View>
  );
}
