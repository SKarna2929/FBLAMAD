import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Avatar } from '@/components/Avatar';
import { IconButton } from '@/components/IconButton';
import { PressableScale } from '@/components/PressableScale';
import { TourTarget } from '@/components/tour/TourTarget';
import type { AvatarConfig } from '@/models';
import { accentItalic } from '@/theme/typography';
import { useTheme } from '@/theme/theme';

interface Props {
  avatar: AvatarConfig;
  /** New things the crew did since the bell was last opened. */
  unseen: number;
  onProfile: () => void;
  onMenu: () => void;
  onActivity: () => void;
}

/** Top of Home: my avatar and the menu in one pill, the wordmark, and the bell. */
export function HomeHeader({ avatar, unseen, onProfile, onMenu, onActivity }: Props) {
  const { colors, type, shadows, isDark, highContrast, touch } = useTheme();
  const badge = unseen > 9 ? '9+' : String(unseen);
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.pill,
          {
            borderRadius: touch,
            backgroundColor: isDark ? colors.surfaceRaised : colors.surface,
            boxShadow: isDark ? undefined : shadows.soft,
            borderWidth: highContrast ? 1.5 : 0,
            borderColor: colors.outline,
          },
        ]}
      >
        <PressableScale onPress={onProfile} accessibilityRole="button" accessibilityLabel="Open your profile" scaleTo={0.92} style={[styles.center, { width: touch, height: touch }]}>
          <Avatar config={avatar} size={touch - 8} framing="head" accessibilityLabel="" />
        </PressableScale>
        <TourTarget id="trips.menu">
          <PressableScale onPress={onMenu} accessibilityRole="button" accessibilityLabel="Menu" scaleTo={0.92} style={[styles.center, { width: touch, height: touch }]}>
            <Ionicons name="menu" size={22} color={colors.text} />
          </PressableScale>
        </TourTarget>
      </View>
      <Text accessibilityRole="header" numberOfLines={1} style={[type.h1, accentItalic(), styles.word, { color: colors.text }]}>
        Atlas
      </Text>
      {/* As wide as the pill, so the wordmark stays in the middle. */}
      <View style={{ width: touch * 2, alignItems: 'flex-end' }}>
        <IconButton icon="notifications-outline" accessibilityLabel={unseen > 0 ? `Activity, ${unseen} new` : 'Activity'} onPress={onActivity} />
        {unseen > 0 ? (
          <View pointerEvents="none" aria-hidden style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.bg }]}>
            <Text maxFontSizeMultiplier={1.2} style={[type.micro, { color: isDark ? colors.onGradient : colors.onPhoto }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  pill: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  word: { flex: 1, textAlign: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 22, height: 22, paddingHorizontal: 4, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
