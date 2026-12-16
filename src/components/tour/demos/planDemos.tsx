import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { images } from '@/theme/images';
import { useTheme } from '@/theme/theme';

import { Badge, Chip, During, Face, Line, Reveal, seg, Stage, styles, Tile, useLoop } from './kit';
import type { DemoProps } from './types';

/** The deck: a card swipes right (Yes), left (No) and up (Must-do), with a veto to finish. */
export function SwipeDemo(props: DemoProps) {
  const p = useLoop(props, 5200, 0.17);
  const { colors, type } = useTheme();
  const card = useAnimatedStyle(() => {
    const r = seg(p.value, 0.1, 0.22) - seg(p.value, 0.24, 0.32);
    const l = seg(p.value, 0.36, 0.48) - seg(p.value, 0.5, 0.58);
    const u = seg(p.value, 0.62, 0.74) - seg(p.value, 0.76, 0.84);
    return {
      opacity: 1 - seg(p.value, 0.92, 1),
      transform: [{ translateX: (r - l) * 70 }, { translateY: -u * 30 }, { rotate: `${(r - l) * 12}deg` }],
    };
  });
  return (
    <Stage size={props.size}>
      <Animated.View style={[{ width: 130, height: 120, borderRadius: 16, overflow: 'hidden' }, card]}>
        <Image source={images.swipe} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
        <View style={{ flex: 1, justifyContent: 'flex-end', padding: 8, backgroundColor: colors.photoGlass }}>
          <Text style={[type.label, { color: colors.onPhoto }]}>Balloon ride</Text>
        </View>
        <During p={p} from={0.12} to={0.24} style={{ position: 'absolute', top: 8, left: 8 }}>
          <Chip label="Yes" icon="heart" tone="good" />
        </During>
        <During p={p} from={0.38} to={0.5} style={{ position: 'absolute', top: 8, right: 8 }}>
          <Chip label="No" icon="close" tone="bad" />
        </During>
        <During p={p} from={0.64} to={0.76} style={{ position: 'absolute', top: 8, alignSelf: 'center' }}>
          <Chip label="Must-do" icon="star" tone="dark" />
        </During>
      </Animated.View>
    </Stage>
  );
}

/** The group deck: a pasted link becomes a card, and the crew's picks cluster on the map. */
export function GroupDeckDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors } = useTheme();
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 14 }]}>
        <View style={{ gap: 8 }}>
          <Reveal p={p} at={0.05} from="left">
            <Chip label="tiktok.com/…/cafe" icon="link" />
          </Reveal>
          <Reveal p={p} at={0.22} from="up">
            <Tile style={{ width: 120 }}>
              <Line bold>Rooftop café</Line>
              <Line tone="subtle">From your link</Line>
            </Tile>
          </Reveal>
        </View>
        <View style={{ width: 110, height: 100, borderRadius: 14, backgroundColor: colors.surfaceSunken }}>
          {[
            [30, 30, 0],
            [52, 40, 1],
            [40, 58, 2],
            [78, 70, 3],
          ].map(([x, y, i]) => (
            <Reveal key={i} p={p} at={0.4 + i * 0.08} from="pop" style={{ position: 'absolute', left: x, top: y }}>
              <Face i={i} size={20} />
            </Reveal>
          ))}
        </View>
      </View>
    </Stage>
  );
}

/** Trip Copilot: describe the trip, and a plan writes itself. */
export function CopilotDemo(props: DemoProps) {
  const p = useLoop(props);
  return (
    <Stage size={props.size}>
      <Reveal p={p} at={0.02} from="right" style={{ alignSelf: 'center' }}>
        <Chip label="4 days, food and beaches" icon="chatbubble-ellipses" tone="dark" />
      </Reveal>
      <Reveal p={p} at={0.2} from="pop" style={{ marginVertical: 6 }}>
        <Badge icon="sparkles" tone="accent" size={28} />
      </Reveal>
      {['Day 1 · Market food tour', 'Day 2 · Beach and sunset', 'Day 3 · Old town walk'].map((t, i) => (
        <Reveal key={t} p={p} at={0.34 + i * 0.12} from="up">
          <Line>{t}</Line>
        </Reveal>
      ))}
    </Stage>
  );
}

/** The itinerary: a day's plan builds up, one ticket at a time. */
export function ItineraryDemo(props: DemoProps) {
  const p = useLoop(props);
  const rows = [
    ['9:00 AM', 'Market breakfast', '$12'],
    ['1:00 PM', 'Boat tour', '$45'],
    ['7:30 PM', 'Trastevere dinner', '$30'],
  ];
  return (
    <Stage size={props.size}>
      {rows.map(([time, what, price], i) => (
        <Reveal key={what} p={p} at={0.08 + i * 0.16} from="right" style={{ marginVertical: 3 }}>
          <Tile style={[styles.row, { width: 240, paddingVertical: 6 }]}>
            <Line tone="subtle" style={{ width: 60 }}>
              {time}
            </Line>
            <Line bold style={{ flex: 1 }}>
              {what}
            </Line>
            <Line>{price}</Line>
          </Tile>
        </Reveal>
      ))}
    </Stage>
  );
}

/** Two plans overlap, the clash is flagged, and one moves out of the way. */
export function ClashDemo(props: DemoProps) {
  const p = useLoop(props, 4600, 0.85);
  const { colors } = useTheme();
  const second = useAnimatedStyle(() => ({ transform: [{ translateY: 28 - seg(p.value, 0.12, 0.25) * 18 + seg(p.value, 0.62, 0.75) * 34 }], opacity: 1 - seg(p.value, 0.92, 1) }));
  const warn = useAnimatedStyle(() => ({ opacity: seg(p.value, 0.28, 0.34) * (1 - seg(p.value, 0.62, 0.68)) }));
  const ok = useAnimatedStyle(() => ({ opacity: seg(p.value, 0.72, 0.78) * (1 - seg(p.value, 0.92, 1)) }));
  return (
    <Stage size={props.size}>
      <View style={{ width: 230, height: 110 }}>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 40, height: 34, borderRadius: 10, backgroundColor: colors.accentSoft, padding: 8 }}>
          <Line bold>Food walk · 7:30–10:30</Line>
        </View>
        <Animated.View style={[{ position: 'absolute', top: 0, left: 40, right: 0, height: 34, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 8 }, second]}>
          <Line bold>Concert · 9:00</Line>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', bottom: 0, alignSelf: 'center' }, warn]}>
          <Chip label="These overlap" icon="alert-circle" tone="bad" />
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', bottom: 0, alignSelf: 'center' }, ok]}>
          <Chip label="Fixed" icon="checkmark" tone="good" />
        </Animated.View>
      </View>
    </Stage>
  );
}

/** A decision with a deadline: the crew votes, and silence counts as opting out. */
export function DecisionDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors } = useTheme();
  return (
    <Stage size={props.size}>
      <Chip label="Closes in 42m" icon="time" tone="warn" />
      <View style={[styles.row, { marginTop: 12, gap: 10 }]}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ alignItems: 'center' }}>
            <Face i={i} />
            <Reveal p={p} at={0.15 + i * 0.12} from="pop" style={{ marginTop: 4 }}>
              <Chip icon="checkmark" tone="good" />
            </Reveal>
          </View>
        ))}
        <View style={{ alignItems: 'center', opacity: 0.6 }}>
          <View style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.outline, borderStyle: 'dashed' }}>
            <Face i={3} />
          </View>
          <Reveal p={p} at={0.6} from="pop" style={{ marginTop: 4 }}>
            <Chip label="Opted out" tone="plain" />
          </Reveal>
        </View>
      </View>
    </Stage>
  );
}
