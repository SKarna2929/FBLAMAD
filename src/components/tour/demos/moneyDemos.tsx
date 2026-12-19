import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useTheme } from '@/theme/theme';

import { Badge, Chip, During, Face, Line, Reveal, seg, Stage, styles, Tile, useLoop } from './kit';
import type { DemoProps } from './types';

/** The budget: your share leads, and the days' spending rises in bars. */
export function BudgetDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors, type } = useTheme();
  const heights = [40, 62, 30, 52];
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 14, alignItems: 'flex-end' }]}>
        <View style={{ padding: 12, borderRadius: 16, backgroundColor: colors.primary, width: 120 }}>
          <Text style={[type.caption, { color: colors.onPrimarySubtle }]}>Your share</Text>
          <Text style={[type.h2, { color: colors.onPrimary }]}>$319</Text>
        </View>
        <View style={[styles.row, { gap: 6, alignItems: 'flex-end', height: 80 }]}>
          {heights.map((h, i) => (
            <Bar key={i} p={p} at={0.12 + i * 0.1} height={h} />
          ))}
        </View>
      </View>
    </Stage>
  );
}

function Bar({ p, at, height }: { p: ReturnType<typeof useLoop>; at: number; height: number }) {
  const { colors } = useTheme();
  const a = useAnimatedStyle(() => ({ height: 4 + (height - 4) * seg(p.value, at, at + 0.14) * (1 - seg(p.value, 0.92, 1)) }));
  return <Animated.View style={[{ width: 16, borderRadius: 6, backgroundColor: colors.success }, a]} />;
}

/** Your private cap: only you see it, and the crew sees only a comfort zone. */
export function PrivateCapDemo(props: DemoProps) {
  const p = useLoop(props);
  return (
    <Stage size={props.size}>
      <Reveal p={p} at={0.05} from="pop">
        <Badge icon="lock-closed" tone="dark" size={40} />
      </Reveal>
      <Reveal p={p} at={0.2} from="up" style={{ marginTop: 8 }}>
        <Chip label="$80/day · only you see this" icon="eye-off" />
      </Reveal>
      <Reveal p={p} at={0.45} from="up" style={[styles.row, { marginTop: 8, gap: 4 }]}>
        <Line tone="subtle">The crew sees:</Line>
        <Chip label="$$" tone="good" />
      </Reveal>
    </Stage>
  );
}

/** An expense drops in and splits evenly between the people it's for. */
export function ExpenseSplitDemo(props: DemoProps) {
  const p = useLoop(props);
  return (
    <Stage size={props.size}>
      <Reveal p={p} at={0.04} from="down">
        <Tile style={[styles.row, { width: 220 }]}>
          <Badge icon="restaurant" size={28} />
          <Line bold style={{ flex: 1, marginLeft: 8 }}>
            Dinner
          </Line>
          <Line bold>$80</Line>
        </Tile>
      </Reveal>
      <View style={[styles.row, { marginTop: 12, gap: 12 }]}>
        {[0, 1, 2, 3].map((i) => (
          <Reveal key={i} p={p} at={0.3 + i * 0.08} from="up" style={{ alignItems: 'center' }}>
            <Face i={i} size={28} />
            <Line>$20</Line>
          </Reveal>
        ))}
      </View>
    </Stage>
  );
}

/** Scanning a bill's QR: a line sweeps the code and you join that split. */
export function ScanBillDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors } = useTheme();
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateY: seg(p.value, 0.08, 0.5) * 96 }], opacity: 1 - seg(p.value, 0.5, 0.56) }));
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 14 }]}>
        <Tile style={{ width: 110, height: 110, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="qr-code" size={72} color={colors.text} />
          <Animated.View style={[{ position: 'absolute', left: 6, right: 6, top: 6, height: 2, backgroundColor: colors.success }, sweep]} />
        </Tile>
        <Reveal p={p} at={0.56} from="left" style={{ gap: 6 }}>
          <Chip label="Dinner · $58" icon="receipt" />
          <Chip label="You joined the split" icon="checkmark" tone="good" />
        </Reveal>
      </View>
    </Stage>
  );
}

/** A receipt photo is read on the phone: a sweep down the paper, then the total fills the amount. */
export function ReceiptPhotoDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors } = useTheme();
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateY: seg(p.value, 0.08, 0.46) * 104 }], opacity: 1 - seg(p.value, 0.46, 0.52) }));
  const totalRow = useAnimatedStyle(() => ({ backgroundColor: seg(p.value, 0.48, 0.56) > 0.5 ? colors.successSoft : 'transparent' }));
  const rows: [string, string][] = [
    ['Pizza', '12.00'],
    ['Pasta', '14.50'],
    ['Tax', '3.42'],
  ];
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 14 }]}>
        <Tile style={{ width: 118, paddingVertical: 10, gap: 2 }}>
          {rows.map(([l, a]) => (
            <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Line tone="subtle">{l}</Line>
              <Line tone="subtle">{a}</Line>
            </View>
          ))}
          <Animated.View style={[{ flexDirection: 'row', justifyContent: 'space-between', borderRadius: 6, marginTop: 2 }, totalRow]}>
            <Line bold>TOTAL</Line>
            <Line bold>29.92</Line>
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: 6, right: 6, top: 6, height: 2, backgroundColor: colors.success }, sweep]} />
        </Tile>
        <View style={{ gap: 6 }}>
          <Reveal p={p} at={0.3} from="pop">
            <Badge icon="camera" />
          </Reveal>
          <Reveal p={p} at={0.58} from="left">
            <Chip label="Amount · $29.92" icon="checkmark" tone="good" />
          </Reveal>
        </View>
      </View>
    </Stage>
  );
}

/** Settle up: six people, the fewest payments, and everyone's square. */
export function SettleUpDemo(props: DemoProps) {
  const p = useLoop(props);
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 8 }]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Face key={i} i={i} size={30} />
        ))}
      </View>
      <View style={{ height: 34, marginTop: 10, justifyContent: 'center', alignItems: 'center' }}>
        <During p={p} from={0.1} to={0.42} style={{ position: 'absolute' }}>
          <Chip label="Who owes whom?" icon="swap-horizontal" />
        </During>
        <During p={p} from={0.46} to={0.92} style={{ position: 'absolute' }}>
          <Chip label="Settled in 5 payments" icon="checkmark-done" tone="good" />
        </During>
      </View>
    </Stage>
  );
}
