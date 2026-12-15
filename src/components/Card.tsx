import type { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

import { useTheme } from '@/theme/theme';
import { PressableScale } from './PressableScale';

interface Props {
  children: ReactNode;
  onPress?: () => void;
  variant?: 'surface' | 'raised' | 'sunken';
  padded?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Soft rounded card: white on the white canvas (light) or graphite on charcoal (dark), a 28 pt
 * radius, a hairline plus a layered soft shadow to lift it, and in multi-generational mode a full 3:1 outline.
 */
export function Card({
  children,
  onPress,
  variant = 'surface',
  padded = true,
  accessibilityLabel,
  accessibilityHint,
  style,
}: Props) {
  const { colors, radii, shadows, spacing, isDark, highContrast } = useTheme();
  const bg = variant === 'raised' ? colors.surfaceRaised : variant === 'sunken' ? colors.surfaceSunken : colors.surface;
  const base: ViewStyle = {
    backgroundColor: bg,
    borderRadius: radii.xl,
    padding: padded ? spacing.card : 0,
    borderWidth: highContrast ? 1.5 : variant === 'surface' ? 1 : 0,
    borderColor: highContrast ? colors.outline : colors.glassBorder,
    overflow: 'hidden',
    boxShadow: variant === 'surface' && !isDark ? shadows.soft : undefined,
  };

  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={[base, style]}
    >
      {children}
    </PressableScale>
  );
}
