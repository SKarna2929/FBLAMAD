import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastStore } from '@/stores/toastStore';
import { DURATION, riseIn, sinkOut } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

/** Renders the current toast above the tab bar. Announced to screen readers as it appears. */
export function ToastHost() {
  const { colors, type } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useToastStore((s) => s.toast);
  const hide = useToastStore((s) => s.hide);
  const lift = useToastStore((s) => s.lift);
  if (!t) return null;
  const icon = t.tone === 'error' ? 'alert-circle' : t.tone === 'success' ? 'checkmark-circle' : 'information-circle';
  const tint = t.tone === 'error' ? colors.danger : t.tone === 'success' ? colors.success : colors.accentText;

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
      <Animated.View
        key={t.id}
        entering={riseIn(0, 12, DURATION.base)}
        exiting={sinkOut()}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[
          styles.toast,
          {
            marginBottom: Math.max(insets.bottom, 14) + 84 + lift,
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.border,
          },
        ]}
      >
        <Ionicons name={icon} size={20} color={tint} style={{ marginRight: 12 }} />
        <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>{t.message}</Text>
        {t.actionLabel ? (
          <Pressable
            onPress={() => {
              t.onAction?.();
              hide(t.id);
            }}
            accessibilityRole="button"
            hitSlop={10}
            style={styles.action}
          >
            <Text style={[type.label, { color: colors.accentText }]}>{t.actionLabel}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    marginHorizontal: 16,
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    boxShadow: '0px 12px 30px rgba(0,0,0,0.35)',
  },
  action: { marginLeft: 12, paddingVertical: 8, paddingHorizontal: 4 },
});
