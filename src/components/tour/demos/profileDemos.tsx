import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '@/theme/theme';

import { Chip, Line, Reveal, seg, Stage, styles, Tile, useLoop } from './kit';
import type { DemoProps } from './types';

/** Easy mode: the switch flips and the text grows. */
export function EasyModeDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors, type } = useTheme();
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: seg(p.value, 0.15, 0.25) * 18 * (1 - seg(p.value, 0.92, 1)) }] }));
  const track = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * seg(p.value, 0.15, 0.25) * (1 - seg(p.value, 0.92, 1)) }));
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.2 * seg(p.value, 0.3, 0.45) * (1 - seg(p.value, 0.92, 1)) }] }));
  return (
    <Stage size={props.size}>
      <Tile style={[styles.row, { width: 200 }]}>
        <Line bold style={{ flex: 1 }}>
          Easy mode
        </Line>
        <View style={{ width: 42, height: 24, borderRadius: 12, justifyContent: 'center', padding: 3 }}>
          <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 12, backgroundColor: colors.success }, track]} />
          <Animated.View style={[{ width: 18, height: 18, borderRadius: 9, backgroundColor: colors.surface }, knob]} />
        </View>
      </Tile>
      <Animated.View style={[{ marginTop: 16 }, grow]}>
        <Text style={[type.label, { color: colors.text }]}>Bigger text, bigger buttons</Text>
      </Animated.View>
    </Stage>
  );
}

/** Needs and vibes: what matters to you, shared with the crew. */
export function NeedsDemo(props: DemoProps) {
  const p = useLoop(props);
  const items = [
    ['Vegetarian', 'leaf'],
    ['Step-free', 'accessibility'],
    ['Early nights', 'moon'],
    ['Foodie', 'restaurant'],
  ] as const;
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { flexWrap: 'wrap', width: 240, justifyContent: 'center', gap: 6 }]}>
        {items.map(([label, icon], i) => (
          <Reveal key={label} p={p} at={0.06 + i * 0.1} from="pop">
            <Chip label={label} icon={icon} tone={i < 2 ? 'accent' : 'plain'} />
          </Reveal>
        ))}
      </View>
      <Reveal p={p} at={0.55} from="up" style={{ marginTop: 10 }}>
        <Line tone="subtle">The crew plans around them</Line>
      </Reveal>
    </Stage>
  );
}
