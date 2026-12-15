import { StyleProp, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';
import { GlassView } from './GlassView';
import { PressableScale } from './PressableScale';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  /** Required — icon-only buttons need a spoken name. */
  accessibilityLabel: string;
  onPress: () => void;
  /**
   * surface  white circle (graphite in dark mode)
   * photo    white circle with ink glyph — sits on photography (back, favourite…)
   * glass    smoked translucent circle with a white glyph — quieter, on photography
   * accent   solid brand-blue circle — the round call to action
   */
  variant?: 'surface' | 'glass' | 'photo' | 'accent';
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'surface',
  size,
  disabled,
  style,
}: Props) {
  const { colors, shadows, isDark, highContrast, touch: minTouch } = useTheme();
  size = size ?? minTouch;
  const round: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
  };
  const fg =
    variant === 'accent' ? colors.onPrimary : variant === 'glass' ? colors.onPhoto : variant === 'photo' ? colors.onPill : colors.text;
  const glyph = <Ionicons name={icon} size={Math.round(size * 0.44)} color={fg} />;

  let body;
  if (variant === 'glass') {
    body = (
      <GlassView tone="photo" style={round}>
        {glyph}
      </GlassView>
    );
  } else {
    const fill: ViewStyle =
      variant === 'accent'
        ? { backgroundColor: colors.primary, boxShadow: shadows.glow }
        : variant === 'photo'
          ? { backgroundColor: colors.pill, boxShadow: shadows.float }
          : {
              backgroundColor: isDark ? colors.surfaceRaised : colors.surface,
              boxShadow: isDark ? undefined : shadows.soft,
              borderWidth: highContrast ? 1.5 : 0,
              borderColor: colors.outline,
            };
    body = <View style={[round, fill]}>{glyph}</View>;
  }

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.9}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={size < minTouch ? (minTouch - size) / 2 : undefined}
      style={[{ opacity: disabled ? 0.4 : 1 }, style]}
    >
      {body}
    </PressableScale>
  );
}
