import { ReactNode, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useCalmMotion, useTheme } from '@/theme/theme';
import { BrandMark } from './BrandMark';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  action?: ReactNode;
  /** Optional preview content rendered under the message (e.g. ghost cards). */
  children?: ReactNode;
}

/** Friendly empty screen: a glowing icon orb, a headline, and the next step. */
export function EmptyState({ icon, title, message, action, children }: Props) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.block}>
      <GlowOrb icon={icon} />
      <Text style={[type.h1, { color: colors.text, marginTop: 24, textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.body, { color: colors.subtle, marginTop: 8, textAlign: 'center', maxWidth: 320 }]}>
        {message}
      </Text>
      {action ? <View style={{ marginTop: 24, alignSelf: 'stretch' }}>{action}</View> : null}
      {children}
    </View>
  );
}

/** The softly breathing icon orb. */
export function GlowOrb({ icon, danger = false }: { icon: keyof typeof Ionicons.glyphMap; danger?: boolean }) {
  const { colors, shadows, isDark } = useTheme();
  const reduce = useCalmMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [pulse, reduce]);

  const halo = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.12 }],
    opacity: 0.55 - pulse.value * 0.25,
  }));

  return (
    <View style={styles.orbWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.halo, { backgroundColor: danger ? colors.dangerSoft : colors.accentSoft }, halo]} />
      <View
        style={[
          styles.orb,
          {
            backgroundColor: isDark ? colors.surfaceRaised : colors.surface,
            borderColor: isDark ? colors.border : 'transparent',
            boxShadow: isDark ? undefined : shadows.soft,
          },
        ]}
      >
        <Ionicons name={icon} size={38} color={danger ? colors.danger : colors.accent} />
      </View>
    </View>
  );
}

export function LoadingView({ label }: { label?: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]} accessibilityLabel={label ?? 'Loading'}>
      <BrandMark size={56} />
      <ActivityIndicator color={colors.subtle} style={{ marginTop: 20 }} />
      {label ? <Text style={[type.bodySm, { color: colors.subtle, marginTop: 12 }]}>{label}</Text> : null}
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.fill}>
      <Ionicons name="cloud-offline-outline" size={40} color={colors.danger} accessibilityElementsHidden />
      <Text style={[type.body, { color: colors.text, marginTop: 12, textAlign: 'center' }]}>{message}</Text>
      {onRetry ? (
        <Text
          accessibilityRole="button"
          onPress={onRetry}
          style={[type.button, { color: colors.accentText, marginTop: 16, paddingVertical: 12, paddingHorizontal: 16, textDecorationLine: 'underline' }]}
        >
          Try again
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 28 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  orbWrap: { width: 132, height: 132, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 132, height: 132, borderRadius: 66 },
  orb: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
