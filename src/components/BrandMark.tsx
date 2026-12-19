import { View } from 'react-native';
import { Image } from 'expo-image';

import { sand } from '@/theme/colors';

const MARK = require('../../assets/brand/mark.png');

interface Props {
  size?: number;
}

/**
 * The Atlas mark: the official globe-and-plane logo on a cream tile, the same as the app icon. The
 * cream tile keeps the brown and gold legible on photos, light screens and dark screens alike.
 */
export function BrandMark({ size = 44 }: Props) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Atlas"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.26,
        backgroundColor: sand.paper,
        borderWidth: 1,
        borderColor: sand.sand,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <Image source={MARK} style={{ width: size * 0.86, height: size * 0.86 }} contentFit="contain" accessible={false} alt="" />
    </View>
  );
}
