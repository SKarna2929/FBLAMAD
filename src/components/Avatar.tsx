import { memo, useId, useMemo } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';

import { avatarKey, bubbleFor, describeAvatar } from '@/logic/avatar';
import type { AvatarConfig } from '@/models';
import { AvatarFraming, renderAvatarSvg } from '@/services/avatarRenderer';
import { useTheme } from '@/theme/theme';

interface Props {
  config: AvatarConfig;
  size: number;
  framing?: AvatarFraming;
  /** Draws a ring in this color (or the theme accent when `true`). */
  ring?: boolean | string;
  /** Hide the colored bubble (e.g. when drawn on top of its own stage). */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Overrides the generated description; pass '' for decorative avatars. */
  accessibilityLabel?: string;
}

const ID_RE = /(id="|url\(#)([a-z0-9-_]+)([")])/gi;

function AvatarImpl({ config, size, framing = 'bust', ring, bare, style, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const instance = useId().replace(/[^a-zA-Z0-9]/g, '');
  const xml = useMemo(() => {
    const svg = renderAvatarSvg(config, framing);
    // On web all SVG ids share one document, so give each instance its own.
    return Platform.OS === 'web' ? svg.replace(ID_RE, `$1$2${instance}$3`) : svg;
  }, [config, framing, instance]);

  const bubble = bubbleFor(config.bubble);
  const ringColor = ring === true ? colors.accent : typeof ring === 'string' ? ring : null;
  const ringWidth = Math.max(2, Math.round(size * 0.035));
  const outer = ringColor ? size + ringWidth * 4 : size;
  const decorative = accessibilityLabel === '';

  return (
    <View
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : accessibilityLabel ?? describeAvatar(config)}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
      style={[
        {
          width: outer,
          height: outer,
          borderRadius: outer / 2,
          alignItems: 'center',
          justifyContent: 'center',
        },
        ringColor ? { borderWidth: ringWidth, borderColor: ringColor } : null,
        style,
      ]}
    >
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
        {bare ? null : (
          <>
            <LinearGradient
              colors={bubble.colors}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                styles.gloss,
                {
                  width: size * 0.62,
                  height: size * 0.36,
                  borderRadius: size,
                  top: size * 0.06,
                  left: size * 0.1,
                },
              ]}
            />
          </>
        )}
        {/* Wrapped so web paints it above the absolutely positioned bubble layers. */}
        <View style={{ width: size, height: size }}>
          <SvgXml xml={xml} width={size} height={size} />
        </View>
      </View>
    </View>
  );
}

/** Re-render only when the look itself changes, not when a parent rebuilds the config object. */
export const Avatar = memo(
  AvatarImpl,
  (a, b) =>
    a.size === b.size &&
    a.framing === b.framing &&
    a.ring === b.ring &&
    a.bare === b.bare &&
    a.style === b.style &&
    a.accessibilityLabel === b.accessibilityLabel &&
    avatarKey(a.config) === avatarKey(b.config),
);

const styles = StyleSheet.create({
  gloss: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.32)',
    transform: [{ rotate: '-18deg' }],
  },
});
