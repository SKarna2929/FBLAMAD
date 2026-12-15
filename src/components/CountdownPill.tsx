import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { formatCountdown } from '@/logic/dates';
import { STATE_COPY } from '@/logic/ghostPrevention';
import type { DecisionEntry } from '@/viewmodels/useTripData';
import { useTheme } from '@/theme/theme';

/** Ghost Prevention countdown: icon + words + color, so state is never color-only. */
export function CountdownPill({ entry, compact = false }: { entry: DecisionEntry; compact?: boolean }) {
  const { colors, type } = useTheme();
  const { view } = entry;
  const copy = STATE_COPY[view.state];
  const tint =
    view.state === 'warning' ? colors.warning : view.state === 'autoOptOut' ? colors.danger : view.state === 'locked' ? colors.subtle : colors.text;
  const text =
    view.state === 'open' || view.state === 'warning'
      ? `${compact ? '' : 'Closes in '}${formatCountdown(view.msLeft)}`
      : view.state === 'autoOptOut'
        ? `${view.optedOutUids.length} silent → opted out`
        : copy.label;
  const answered = `${view.respondedUids.length}/${view.respondedUids.length + view.silentUids.length}`;

  return (
    <View
      accessible
      accessibilityLabel={`${copy.label}. ${text}. ${answered} answered.`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        borderRadius: 999,
        paddingHorizontal: 12,
        minHeight: 32,
        borderWidth: 1.5,
        borderColor: tint,
        backgroundColor: view.state === 'warning' ? 'rgba(255,184,77,0.12)' : view.state === 'autoOptOut' ? colors.dangerSoft : colors.surfaceRaised,
      }}
    >
      <Ionicons name={copy.icon} size={15} color={tint} style={{ marginRight: 8 }} />
      <Text style={[type.label, { color: tint }]}>{text}</Text>
      {!compact ? <Text style={[type.caption, { color: colors.subtle, marginLeft: 8 }]}>{answered} answered</Text> : null}
    </View>
  );
}
