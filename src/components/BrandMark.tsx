import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { brand } from '@/theme/colors';

interface Props {
  size?: number;
}

/** Together We Go mark: a dotted route joining three travelers on a midnight tile. */
export function BrandMark({ size = 44 }: Props) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Together We Go"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: brand.midnight,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size * 0.7} height={size * 0.7} viewBox="0 0 32 32">
        <Path
          d="M6 25 C 10 12, 18 26, 26 7"
          stroke="#FFFFFF"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeDasharray="0.1 4.6"
          fill="none"
        />
        <Circle cx={6} cy={25} r={3.6} fill="#FFFFFF" />
        <Circle cx={16} cy={18.4} r={3} fill="#FFFFFF" />
        <Circle cx={26} cy={7} r={3.6} fill="#FFFFFF" />
      </Svg>
    </View>
  );
}
