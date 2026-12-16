import { StyleSheet } from 'react-native';
import Animated, { SharedValue, useAnimatedProps } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface Props {
  width: number;
  height: number;
  color: string;
  x: SharedValue<number>;
  y: SharedValue<number>;
  w: SharedValue<number>;
  h: SharedValue<number>;
  r: SharedValue<number>;
}

/**
 * The dim over the whole screen with a rounded window cut out of it. The window's position, size and
 * corner radius are shared values, so it glides between targets on the UI thread.
 */
export function SpotlightMask({ width, height, color, x, y, w, h, r }: Props) {
  const animatedProps = useAnimatedProps(() => {
    const rr = Math.max(0, Math.min(r.value, w.value / 2, h.value / 2));
    const L = x.value;
    const T = y.value;
    const R = x.value + w.value;
    const B = y.value + h.value;
    const outer = `M0 0H${width}V${height}H0Z`;
    if (w.value <= 0 || h.value <= 0) return { d: outer };
    const hole =
      `M${L + rr} ${T}H${R - rr}A${rr} ${rr} 0 0 1 ${R} ${T + rr}V${B - rr}A${rr} ${rr} 0 0 1 ${R - rr} ${B}` +
      `H${L + rr}A${rr} ${rr} 0 0 1 ${L} ${B - rr}V${T + rr}A${rr} ${rr} 0 0 1 ${L + rr} ${T}Z`;
    return { d: outer + hole };
  });

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <AnimatedPath animatedProps={animatedProps} fill={color} fillRule="evenodd" />
    </Svg>
  );
}
