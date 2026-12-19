import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';

import { Badge, Chip, Face, Line, Reveal, Stage, styles, Tile, useLoop } from './kit';
import type { DemoProps } from './types';

/** The feed: messages arrive, and a deadline pill keeps decisions from going quiet. */
export function FeedDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors, type } = useTheme();
  const bubble = (mine: boolean) => ({ maxWidth: 170, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: mine ? colors.primary : colors.surface });
  return (
    <Stage size={props.size}>
      <View style={{ width: 240, gap: 6 }}>
        <Reveal p={p} at={0.05} from="left" style={[styles.row, { gap: 6 }]}>
          <Face i={1} size={22} />
          <View style={bubble(false)}>
            <Text style={[type.caption, { color: colors.text }]}>Who’s in for the boat?</Text>
          </View>
        </Reveal>
        <Reveal p={p} at={0.22} from="right" style={{ alignSelf: 'flex-end' }}>
          <View style={bubble(true)}>
            <Text style={[type.caption, { color: colors.onPrimary }]}>Me!</Text>
          </View>
        </Reveal>
        <Reveal p={p} at={0.42} from="pop" style={{ alignSelf: 'center' }}>
          <Chip label="Vote closes in 6h" icon="time" tone="warn" />
        </Reveal>
      </View>
    </Stage>
  );
}

/** The checklist: things get ticked off, one by one. */
export function ChecklistDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors } = useTheme();
  return (
    <Stage size={props.size}>
      {['Passport', 'Charger', 'Sunscreen'].map((t, i) => (
        <View key={t} style={[styles.row, { width: 180, marginVertical: 4 }]}>
          <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.outline, alignItems: 'center', justifyContent: 'center' }}>
            <Reveal p={p} at={0.12 + i * 0.16} from="pop">
              <Ionicons name="checkmark" size={14} color={colors.success} />
            </Reveal>
          </View>
          <Line style={{ marginLeft: 10 }}>{t}</Line>
        </View>
      ))}
    </Stage>
  );
}

/** Booking: stays drop onto the map, and one gets saved. */
export function BookingDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors } = useTheme();
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 6, marginBottom: 8 }]}>
        <Chip label="Flights" icon="airplane" />
        <Chip label="Stays" icon="bed" tone="dark" />
        <Chip label="Saved" icon="heart" />
      </View>
      <View style={{ width: 240, height: 86, borderRadius: 14, backgroundColor: colors.surfaceSunken }}>
        {[
          [30, 20, '$120'],
          [110, 40, '$95'],
          [180, 14, '$140'],
        ].map(([x, y, price], i) => (
          <Reveal key={i} p={p} at={0.1 + i * 0.1} from="down" style={{ position: 'absolute', left: x as number, top: y as number }}>
            <Chip label={price as string} tone={i === 1 ? 'dark' : 'plain'} />
          </Reveal>
        ))}
        <Reveal p={p} at={0.52} from="pop" style={{ position: 'absolute', left: 150, top: 46 }}>
          <Badge icon="heart" tone="bad" size={26} />
        </Reveal>
      </View>
    </Stage>
  );
}

/** Flights: compare a few, pick one, and it lands on the plan. */
export function FlightsDemo(props: DemoProps) {
  const p = useLoop(props);
  return (
    <Stage size={props.size}>
      {[
        ['8:05 → 11:40', '$212'],
        ['13:20 → 17:05', '$189'],
      ].map(([t, price], i) => (
        <Reveal key={t} p={p} at={0.05 + i * 0.12} from="right" style={{ marginVertical: 3 }}>
          <Tile style={[styles.row, { width: 230, paddingVertical: 6 }]}>
            <Ionicons name="airplane" size={14} />
            <Line bold style={{ flex: 1, marginLeft: 8 }}>
              {t}
            </Line>
            <Line>{price}</Line>
          </Tile>
        </Reveal>
      ))}
      <Reveal p={p} at={0.45} from="pop" style={{ marginTop: 6 }}>
        <Chip label="Added to Day 1" icon="checkmark" tone="good" />
      </Reveal>
    </Stage>
  );
}
