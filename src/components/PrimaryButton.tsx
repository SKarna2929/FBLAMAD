import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { sunrise } from '@/theme/colors';
import { useTheme } from '@/theme/theme';
import { PressableScale } from './PressableScale';

export type ButtonVariant = 'primary' | 'accent' | 'light' | 'secondary' | 'ghost' | 'danger';

interface Props {
  label: string;
  onPress: () => void;
  busy?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Icon after the label, drawn in a round chip at the right end (e.g. a forward arrow). */
  trailingIcon?: keyof typeof Ionicons.glyphMap;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pill button used for every main action.
 *   primary   solid Voyage Blue pill on a soft glow — the everyday call to action
 *   accent    Sunrise gradient (coral → amber) — ONLY for high-energy moments:
 *             celebrations, 100 % matches, sharing the recap
 *   light     white pill, for use on photography
 *   secondary quiet white pill with a hairline
 *   ghost     underlined text link in the brand colour
 *   danger    destructive
 */
export function PrimaryButton({
  label,
  onPress,
  busy = false,
  icon,
  trailingIcon,
  variant = 'primary',
  size = 'lg',
  disabled = false,
  accessibilityHint,
  style,
}: Props) {
  const { colors, type, shadows, isDark, touch } = useTheme();
  const inactive = disabled || busy;

  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string; gradient?: readonly [string, string] }> = {
    primary: { bg: colors.primary, fg: colors.onPrimary },
    accent: { bg: sunrise[0], fg: colors.onGradient, gradient: sunrise },
    light: { bg: colors.pill, fg: colors.onPill },
    secondary: { bg: isDark ? colors.surfaceRaised : colors.surface, fg: colors.text, border: isDark ? undefined : colors.border },
    ghost: { bg: 'transparent', fg: colors.accentText },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: colors.danger },
  };
  const p = palette[variant];
  const height = Math.max(size === 'lg' ? 56 : 48, touch);
  const chip = height - 16;
  const pad = size === 'lg' ? 24 : 20;

  const content = busy ? (
    <ActivityIndicator color={p.fg} />
  ) : (
    <View style={styles.row}>
      {icon ? <Ionicons name={icon} size={20} color={p.fg} style={{ marginRight: 8 }} /> : null}
      <Text style={[type.button, { color: p.fg, textAlign: 'center', flexShrink: 1 }, variant === 'ghost' && styles.underline]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
  const onChip = variant === 'primary' || variant === 'accent';
  const trailing =
    trailingIcon && !busy ? (
      <View style={[styles.chip, { width: chip, height: chip, borderRadius: chip / 2, backgroundColor: onChip ? colors.pill : colors.primary }]}>
        <Ionicons name={trailingIcon} size={20} color={onChip ? colors.onPill : colors.onPrimary} />
      </View>
    ) : null;
  const fillStyle = [styles.fill, { minHeight: height, paddingHorizontal: trailing ? chip + 16 : pad }];

  return (
    <PressableScale
      onPress={onPress}
      disabled={inactive}
      feedback={variant === 'ghost' ? 'select' : 'tap'}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      style={[
        styles.base,
        {
          backgroundColor: p.gradient ? undefined : p.bg,
          minHeight: height,
          borderWidth: p.border ? 1 : 0,
          borderColor: p.border,
          opacity: disabled && !busy ? 0.4 : 1,
          // The brand button floats on a glow of its own colour; it drops away when disabled.
          boxShadow: variant === 'primary' && !inactive ? shadows.glow : undefined,
        },
        style,
      ]}
    >
      {p.gradient ? (
        <LinearGradient colors={p.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fillStyle}>
          {content}
          {trailing}
        </LinearGradient>
      ) : (
        <View style={fillStyle}>
          {content}
          {trailing}
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 999, overflow: 'hidden' },
  fill: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  chip: { position: 'absolute', right: 8, alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
