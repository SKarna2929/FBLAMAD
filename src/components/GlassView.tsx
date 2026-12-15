import { ReactNode } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

import { useTheme } from '@/theme/theme';

interface Props {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** 'photo' = dark smoked glass for use over photography (same in both themes). */
  tone?: 'auto' | 'photo';
  intensity?: number;
}

/**
 * Frosted-glass surface. Real blur on iOS and web; Android gets a denser translucent
 * fill instead (Android blur needs a BlurTargetView wrapper around the whole screen).
 */
export function GlassView({ children, style, tone = 'auto', intensity = 40 }: Props) {
  const { colors, isDark } = useTheme();
  const photo = tone === 'photo';
  const fill = photo ? colors.photoGlass : colors.glass;
  const border = photo ? colors.photoGlassBorder : colors.glassBorder;
  const blur = Platform.OS !== 'android';

  return (
    <View
      style={[
        styles.base,
        { borderColor: border, backgroundColor: blur ? 'transparent' : opaque(fill) },
        style,
      ]}
    >
      {blur ? (
        <BlurView
          tint={photo || isDark ? 'dark' : 'light'}
          intensity={intensity}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {blur ? <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} /> : null}
      {children}
    </View>
  );
}

/** Without blur behind it, the glass needs more opacity to keep text readable. */
function opaque(rgba: string): string {
  return rgba.replace(/rgba\(([^)]+),\s*([0-9.]+)\)/, (_m, rgb: string, a: string) => {
    const alpha = Math.min(0.94, Number(a) + 0.24);
    return `rgba(${rgb},${alpha})`;
  });
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
