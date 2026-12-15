import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme/theme';

/** Circular progress with the number in the middle (the number is what screen readers hear). */
export function ProgressRing({ ratio, size = 64, label, sublabel }: { ratio: number; size?: number; label: string; sublabel?: string }) {
  const { colors, type } = useTheme();
  const stroke = Math.max(5, Math.round(size * 0.1));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, ratio));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`${label}${sublabel ? ` ${sublabel}` : ''}`} accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - clamped)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[size >= 72 ? type.h2 : type.label, { color: colors.text }]}>{label}</Text>
        {sublabel ? <Text style={[type.micro, { color: colors.subtle }]}>{sublabel}</Text> : null}
      </View>
    </View>
  );
}
