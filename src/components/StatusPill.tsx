import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { TripStage } from '@/models';
import { STAGES } from '@/logic/lifecycle';
import { darkColors } from '@/theme/colors';
import { useTheme } from '@/theme/theme';
import { GlassView } from './GlassView';

/**
 * Trip status: ALWAYS icon + text (never color alone), so the filter chips are never the only
 * cue. `onPhoto` renders smoked glass for use over cover photography.
 */
export function StatusPill({ stage, onPhoto = false, style }: { stage: TripStage; onPhoto?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors, type } = useTheme();
  const info = STAGES[stage];
  const palette = onPhoto ? darkColors : colors;
  const tint = info.status === 'Upcoming' ? palette.statusUpcoming : info.status === 'Ongoing' ? palette.statusOngoing : palette.statusPast;
  const content = (
    <>
      <Ionicons name={info.statusIcon} size={14} color={tint} style={{ marginRight: 8 }} />
      <Text style={[type.label, { color: onPhoto ? '#fff' : colors.text }]}>
        {info.status} · {info.label}
      </Text>
    </>
  );
  const base: ViewStyle = { flexDirection: 'row', alignItems: 'center', minHeight: 32, paddingHorizontal: 12, borderRadius: 16, alignSelf: 'flex-start' };
  if (onPhoto) {
    return (
      <GlassView tone="photo" style={[base, style]}>
        <View accessible accessibilityLabel={`${info.status}, ${info.label} stage`} style={{ flexDirection: 'row', alignItems: 'center' }}>
          {content}
        </View>
      </GlassView>
    );
  }
  return (
    <View accessible accessibilityLabel={`${info.status}, ${info.label} stage`} style={[base, { borderWidth: 1, borderColor: colors.outline }, style]}>
      {content}
    </View>
  );
}
