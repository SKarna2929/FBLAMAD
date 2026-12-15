import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { useTheme } from '@/theme/theme';
import { IconButton } from './IconButton';

/** Header for pushed screens: round back button, centred title (and subtitle), optional right action. */
export function TopBar({ title, subtitle, right, onBack, closeIcon = false }: { title: string; subtitle?: string; right?: ReactNode; onBack?: () => void; closeIcon?: boolean }) {
  const { colors, type } = useTheme();
  const navigation = useNavigation();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingBottom: 16 }}>
      <IconButton
        icon={closeIcon ? 'close' : 'chevron-back'}
        accessibilityLabel={closeIcon ? 'Close' : 'Back'}
        onPress={onBack ?? (() => navigation.goBack())}
        size={48}
      />
      <View style={{ flex: 1, marginHorizontal: 12, alignItems: 'center' }}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.text, textAlign: 'center' }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2, textAlign: 'center' }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? <View style={{ width: 48 }} />}
    </View>
  );
}
