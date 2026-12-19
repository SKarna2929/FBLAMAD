import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { images } from '@/theme/images';
import { useTheme } from '@/theme/theme';

import { Badge, Chip, Face, Line, Reveal, seg, shown, Stage, styles, Tile, useLoop } from './kit';
import type { DemoProps } from './types';

/** Friends join a trip card one after another. */
export function CrewDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors, type } = useTheme();
  return (
    <Stage size={props.size}>
      <Reveal p={p} at={0} from="pop">
        <View style={{ width: 200, height: 84, borderRadius: 16, overflow: 'hidden' }}>
          <Image source={images.homeHero} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
          <View style={{ flex: 1, padding: 10, justifyContent: 'flex-end', backgroundColor: colors.photoGlass }}>
            <Text style={[type.h3, { color: colors.onPhoto }]}>Kyoto trip</Text>
          </View>
        </View>
      </Reveal>
      <View style={[styles.row, { marginTop: 10, gap: 6 }]}>
        {[0, 1, 2, 3].map((i) => (
          <Reveal key={i} p={p} at={0.15 + i * 0.13} from={i % 2 ? 'right' : 'left'}>
            <Face i={i} />
          </Reveal>
        ))}
      </View>
    </Stage>
  );
}

/** A search for a destination fills in and a photo result rises. */
export function DestinationDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors } = useTheme();
  return (
    <Stage size={props.size}>
      <Tile style={[styles.row, { width: 220 }]}>
        <Ionicons name="search" size={14} color={colors.subtle} />
        <View style={{ marginLeft: 6, height: 18, flex: 1 }}>
          {['A', 'Ama', 'Amalfi'].map((t, i) => (
            <Typed key={t} p={p} at={0.08 + i * 0.1} until={i < 2 ? 0.18 + i * 0.1 : 1} text={t} />
          ))}
        </View>
      </Tile>
      <Reveal p={p} at={0.42} style={{ marginTop: 10 }}>
        <View style={[styles.row, { width: 220, borderRadius: 14, backgroundColor: colors.surface, padding: 6 }]}>
          <Image source={images.plan} style={{ width: 44, height: 44, borderRadius: 10 }} contentFit="cover" />
          <View style={{ marginLeft: 8 }}>
            <Line bold>Amalfi Coast</Line>
            <Line tone="subtle">Italy</Line>
          </View>
        </View>
      </Reveal>
    </Stage>
  );
}

/** One version of the typed text: visible from `at` until the next version takes over. */
function Typed({ p, at, until, text }: { p: ReturnType<typeof useLoop>; at: number; until: number; text: string }) {
  const { colors, type } = useTheme();
  const a = useAnimatedStyle(() => ({ opacity: shown(p.value, at, 0.02) * (1 - seg(p.value, until, until + 0.02)) }));
  return <Animated.Text style={[type.caption, { color: colors.text, position: 'absolute' }, a]}>{text}</Animated.Text>;
}

/** An invite code is typed in, box by box, and a friend joins. */
export function JoinCodeDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors, type } = useTheme();
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 6 }]}>
        {'RMEX26'.split('').map((ch, i) => (
          <View key={i} style={{ width: 28, height: 36, borderRadius: 8, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Reveal p={p} at={0.05 + i * 0.07} from="pop">
              <Text style={[type.h3, { color: colors.text }]}>{ch}</Text>
            </Reveal>
          </View>
        ))}
      </View>
      <Reveal p={p} at={0.55} style={[styles.row, { marginTop: 12 }]}>
        <Face i={2} />
        <Chip label="You’re in!" icon="checkmark" tone="good" style={{ marginLeft: 8 }} />
      </Reveal>
    </Stage>
  );
}

/** A highlight moves along a row, like the tab bar or the stage chips. */
function Mover({ p, count, step, children, width = 52 }: { p: ReturnType<typeof useLoop>; count: number; step: number; children: React.ReactNode; width?: number }) {
  const { colors } = useTheme();
  const a = useAnimatedStyle(() => {
    let x = 0;
    for (let i = 1; i < count; i++) x += seg(p.value, i * step, i * step + 0.06) * width;
    return { transform: [{ translateX: x }], opacity: 1 - seg(p.value, 0.92, 1) };
  });
  return (
    <View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft }, a]} />
      {children}
    </View>
  );
}

/** Dream → Plan → Go → Remember: a trip moves through its stages. */
export function StagesDemo(props: DemoProps) {
  const p = useLoop(props, 4600, 0.5);
  const { type, colors } = useTheme();
  const names = ['Dream', 'Plan', 'Go', 'Remember'];
  return (
    <Stage size={props.size}>
      <Mover p={p} count={4} step={0.2} width={70}>
        <View style={styles.row}>
          {names.map((n) => (
            <View key={n} style={{ width: 70, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[type.label, { color: colors.subtle }]}>{n}</Text>
            </View>
          ))}
        </View>
      </Mover>
      <Line tone="subtle" style={{ marginTop: 10 }}>
        Every trip moves through four stages
      </Line>
    </Stage>
  );
}

/** The tab bar: the highlight visits each tab in turn. */
export function TabsDemo(props: DemoProps) {
  const p = useLoop(props, 5000, 0.3);
  const { colors } = useTheme();
  const icons = ['home', 'calendar', 'wallet', 'chatbubbles', 'person'] as const;
  return (
    <Stage size={props.size}>
      <View style={{ padding: 6, borderRadius: 26, backgroundColor: colors.dock }}>
        <Mover p={p} count={5} step={0.16} width={48}>
          <View style={styles.row}>
            {icons.map((n) => (
              <View key={n} style={{ width: 48, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={`${n}-outline`} size={20} color={colors.subtle} />
              </View>
            ))}
          </View>
        </Mover>
      </View>
      <View style={[styles.row, { marginTop: 10, width: 240, justifyContent: 'space-between' }]}>
        {['Trips', 'Plan', 'Budget', 'Feed', 'You'].map((t) => (
          <Line key={t} tone="subtle">
            {t}
          </Line>
        ))}
      </View>
    </Stage>
  );
}

/** Help & features: the replay arrow turns. */
export function ReplayDemo(props: DemoProps) {
  const p = useLoop(props, 3600);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${-seg(p.value, 0.2, 0.6) * 360}deg` }] }));
  return (
    <Stage size={props.size}>
      <Tile style={[styles.row, { width: 230 }]}>
        <Animated.View style={spin}>
          <Badge icon="refresh" tone="accent" />
        </Animated.View>
        <View style={{ marginLeft: 10 }}>
          <Line bold>Replay the tour</Line>
          <Line tone="subtle">Help & features</Line>
        </View>
      </Tile>
    </Stage>
  );
}

/** Who's on the trip: one organizer, everyone else a traveler (as in Trip settings). */
export function RolesDemo(props: DemoProps) {
  const p = useLoop(props);
  const rows = [
    { i: 0, role: 'Organizer', icon: 'ribbon' as const, tone: 'dark' as const },
    { i: 1, role: 'Traveler', icon: 'person' as const, tone: 'plain' as const },
    { i: 3, role: 'Traveler', icon: 'person' as const, tone: 'plain' as const },
  ];
  return (
    <Stage size={props.size}>
      {rows.map((r, k) => (
        <Reveal key={r.i} p={p} at={0.08 + k * 0.15} from="left" style={[styles.row, { width: 210, marginVertical: 3 }]}>
          <Face i={r.i} size={28} />
          <View style={{ flex: 1 }} />
          <Chip label={r.role} icon={r.icon} tone={r.tone} />
        </Reveal>
      ))}
    </Stage>
  );
}

/** The invite code flies off to WhatsApp and X. */
export function InviteDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors, type } = useTheme();
  const fly = useAnimatedStyle(() => {
    const t = seg(p.value, 0.35, 0.6);
    return { opacity: shown(p.value, 0.3, 0.05) * (1 - seg(p.value, 0.6, 0.66)), transform: [{ translateX: t * 70 }, { translateY: -t * 18 }, { scale: 1 - t * 0.4 }] };
  });
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 16 }]}>
        <Tile style={{ alignItems: 'center' }}>
          <Line tone="subtle">Invite code</Line>
          <Text style={[type.h2, { color: colors.text, letterSpacing: 2 }]}>RME-X26</Text>
          <Animated.View style={[{ position: 'absolute', right: 6, top: 6 }, fly]}>
            <Badge icon="paper-plane" tone="dark" size={24} />
          </Animated.View>
        </Tile>
        <View style={{ gap: 8 }}>
          <Reveal p={p} at={0.58} from="pop">
            <Badge icon="logo-whatsapp" tone="good" />
          </Reveal>
          <Reveal p={p} at={0.66} from="pop">
            <Badge icon="logo-x" />
          </Reveal>
        </View>
      </View>
    </Stage>
  );
}
