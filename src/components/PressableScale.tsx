import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptic } from '@/services/haptics';
import { DURATION, EASE, SMOOTH } from '@/theme/motion';
import { useCalmMotion } from '@/theme/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const PRESS_IN = { duration: DURATION.press, easing: EASE };
const PRESS_OUT = { duration: DURATION.release, easing: SMOOTH };

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** How far the element shrinks while held (applied at half depth so it stays subtle). */
  scaleTo?: number;
  feedback?: 'tap' | 'select' | 'thud' | 'none';
}

/** The app's tactile press: a subtle, eased dip that glides back (never a bounce) plus a light haptic tick. With calm motion it skips the dip. */
export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  feedback = 'tap',
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  // Keep the dip subtle: a requested 0.90 becomes 0.95, 0.96 becomes 0.98. With calm motion, no dip at all.
  const calm = useCalmMotion();
  const target = calm ? 1 : 1 - (1 - scaleTo) / 2;
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        scale.set(withTiming(target, PRESS_IN));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, PRESS_OUT));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (feedback !== 'none') haptic[feedback]();
        onPress?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
