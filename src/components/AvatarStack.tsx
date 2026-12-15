import { Text, View } from 'react-native';

import type { AvatarConfig } from '@/models';
import { useTheme } from '@/theme/theme';
import { Avatar } from './Avatar';

interface Props {
  avatars: AvatarConfig[];
  size?: number;
  max?: number;
  /** Border color separating the circles — match the surface they sit on. */
  borderColor?: string;
  /** Optional spoken summary, e.g. "4 travelers". */
  accessibilityLabel?: string;
}

/** Overlapping crew avatars with a "+N" bubble, like the reference trip cards. */
export function AvatarStack({ avatars, size = 34, max = 4, borderColor, accessibilityLabel }: Props) {
  const { colors, type } = useTheme();
  const shown = avatars.slice(0, max);
  const extra = avatars.length - shown.length;
  const edge = borderColor ?? colors.surface;
  const overlap = size * 0.32;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `${avatars.length} ${avatars.length === 1 ? 'traveler' : 'travelers'}`}
      style={{ flexDirection: 'row', alignItems: 'center' }}
    >
      {shown.map((a, i) => (
        <View
          key={i}
          style={{
            marginLeft: i === 0 ? 0 : -overlap,
            borderRadius: size,
            borderWidth: 2,
            borderColor: edge,
            zIndex: max - i,
          }}
        >
          <Avatar config={a} size={size} framing="head" accessibilityLabel="" />
        </View>
      ))}
      {extra > 0 ? (
        <View
          style={{
            marginLeft: -overlap,
            width: size + 4,
            height: size + 4,
            borderRadius: size,
            borderWidth: 2,
            borderColor: edge,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={[type.micro, { color: colors.onPrimary }]}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
}
