import { memo, ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Avatar } from '@/components/Avatar';
import { Chip } from '@/components/Chip';
import { PressableScale } from '@/components/PressableScale';
import {
  ACCESSORIES,
  avatarKey,
  BUBBLES,
  CLOTHING,
  ColorOption,
  EYEBROWS,
  EYES,
  FABRIC_COLORS,
  FACIAL_HAIR,
  GRAPHICS,
  HAIR_COLORS,
  isHeadwear,
  MOUTHS,
  randomAvatar,
  SKIN_TONES,
  TOPS,
} from '@/logic/avatar';
import type { AvatarConfig } from '@/models';
import type { AvatarFraming } from '@/services/avatarRenderer';
import { haptic } from '@/services/haptics';
import { DURATION, EASE, smooth } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';

type CategoryId = 'hair' | 'skin' | 'eyes' | 'mouth' | 'brows' | 'beard' | 'extras' | 'outfit' | 'bubble';

const CATEGORIES: { id: CategoryId; label: string; emoji: string }[] = [
  { id: 'hair', label: 'Hair', emoji: '💇' },
  { id: 'skin', label: 'Skin', emoji: '🎨' },
  { id: 'eyes', label: 'Eyes', emoji: '👀' },
  { id: 'mouth', label: 'Mouth', emoji: '😄' },
  { id: 'brows', label: 'Brows', emoji: '🤨' },
  { id: 'beard', label: 'Beard', emoji: '🧔' },
  { id: 'extras', label: 'Glasses', emoji: '🕶️' },
  { id: 'outfit', label: 'Outfit', emoji: '👕' },
  { id: 'bubble', label: 'Bubble', emoji: '🌈' },
];

interface TileItem {
  id: string;
  label: string;
  /** The full look you get by picking this tile — also what the tile previews. */
  result: AvatarConfig;
}

interface TileGroup {
  kind: 'tiles';
  title: string;
  framing: AvatarFraming;
  items: TileItem[];
  selected: string;
  showLabels?: boolean;
}

interface SwatchGroup {
  kind: 'swatches';
  title: string;
  items: { id: string; label: string; colors: readonly [string, string]; result: AvatarConfig }[];
  selected: string;
}

type Group = TileGroup | SwatchGroup;

const solid = (o: ColorOption) => [`#${o.id}`, `#${o.id}`] as const;

function groupsFor(category: CategoryId, v: AvatarConfig): Group[] {
  switch (category) {
    case 'hair': {
      const hat = isHeadwear(v.top);
      return [
        hat
          ? {
              kind: 'swatches',
              title: 'Hat color',
              selected: v.hatColor,
              items: FABRIC_COLORS.map((c) => ({ ...c, colors: solid(c), result: { ...v, hatColor: c.id } })),
            }
          : {
              kind: 'swatches',
              title: 'Hair color',
              selected: v.hairColor,
              items: HAIR_COLORS.map((c) => ({ ...c, colors: solid(c), result: { ...v, hairColor: c.id } })),
            },
        {
          kind: 'tiles',
          title: 'Hairstyles & hats',
          framing: 'head',
          selected: v.top,
          items: TOPS.map((t) => ({ id: t.id, label: t.label, result: { ...v, top: t.id } })),
        },
      ];
    }
    case 'skin':
      return [
        {
          kind: 'tiles',
          title: 'Skin tone',
          framing: 'head',
          selected: v.skin,
          showLabels: false,
          items: SKIN_TONES.map((s) => ({ id: s.id, label: s.label, result: { ...v, skin: s.id } })),
        },
      ];
    case 'eyes':
      return [
        {
          kind: 'tiles',
          title: 'Eyes',
          framing: 'face',
          selected: v.eyes,
          items: EYES.map((o) => ({ id: o.id, label: o.label, result: { ...v, eyes: o.id } })),
        },
      ];
    case 'mouth':
      return [
        {
          kind: 'tiles',
          title: 'Mouth',
          framing: 'face',
          selected: v.mouth,
          items: MOUTHS.map((o) => ({ id: o.id, label: o.label, result: { ...v, mouth: o.id } })),
        },
      ];
    case 'brows':
      return [
        {
          kind: 'tiles',
          title: 'Eyebrows',
          framing: 'face',
          selected: v.eyebrows,
          items: EYEBROWS.map((o) => ({ id: o.id, label: o.label, result: { ...v, eyebrows: o.id } })),
        },
      ];
    case 'beard':
      return [
        {
          kind: 'swatches',
          title: 'Color (matches your hair)',
          selected: v.hairColor,
          items: HAIR_COLORS.map((c) => ({ ...c, colors: solid(c), result: { ...v, hairColor: c.id } })),
        },
        {
          kind: 'tiles',
          title: 'Facial hair',
          framing: 'head',
          selected: v.facialHair,
          items: FACIAL_HAIR.map((o) => ({ id: o.id, label: o.label, result: { ...v, facialHair: o.id } })),
        },
      ];
    case 'extras': {
      const groups: Group[] = [];
      if (v.accessory !== 'none' && v.accessory !== 'eyepatch') {
        groups.push({
          kind: 'swatches',
          title: 'Frame color',
          selected: v.accessoryColor,
          items: FABRIC_COLORS.map((c) => ({ ...c, colors: solid(c), result: { ...v, accessoryColor: c.id } })),
        });
      }
      groups.push({
        kind: 'tiles',
        title: 'Glasses',
        framing: 'head',
        selected: v.accessory,
        items: ACCESSORIES.map((o) => ({ id: o.id, label: o.label, result: { ...v, accessory: o.id } })),
      });
      return groups;
    }
    case 'outfit': {
      const groups: Group[] = [
        {
          kind: 'swatches',
          title: 'Outfit color',
          selected: v.clothesColor,
          items: FABRIC_COLORS.map((c) => ({ ...c, colors: solid(c), result: { ...v, clothesColor: c.id } })),
        },
        {
          kind: 'tiles',
          title: 'Outfit',
          framing: 'bust',
          selected: v.clothing,
          items: CLOTHING.map((o) => ({ id: o.id, label: o.label, result: { ...v, clothing: o.id } })),
        },
      ];
      if (v.clothing === 'graphicShirt') {
        groups.push({
          kind: 'tiles',
          title: 'Tee graphic',
          framing: 'bust',
          selected: v.graphic,
          items: GRAPHICS.map((o) => ({ id: o.id, label: o.label, result: { ...v, graphic: o.id } })),
        });
      }
      return groups;
    }
    case 'bubble':
      return [
        {
          kind: 'swatches',
          title: 'Bubble color',
          selected: v.bubble,
          items: BUBBLES.map((b) => ({ id: b.id, label: b.label, colors: b.colors, result: { ...v, bubble: b.id } })),
        },
      ];
  }
}

interface Props {
  value: AvatarConfig;
  onChange: (next: AvatarConfig) => void;
  stageSize?: number;
  /** Rendered at the bottom of the options sheet (e.g. the Next button). */
  footer?: ReactNode;
}

export function AvatarBuilder({ value, onChange, stageSize = 184, footer }: Props) {
  const { colors, isDark, radii } = useTheme();
  const [category, setCategory] = useState<CategoryId>('hair');
  const history = useRef<AvatarConfig[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [shuffles, setShuffles] = useState(0);
  // Memoized tiles keep their first onPick, so it must read the latest look from refs.
  const latest = useRef(value);
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    latest.current = value;
    onChangeRef.current = onChange;
  });

  const apply = useCallback((next: AvatarConfig) => {
    const current = latest.current;
    if (avatarKey(next) === avatarKey(current)) return;
    history.current = [...history.current.slice(-29), current];
    setCanUndo(true);
    onChangeRef.current(next);
  }, []);

  const undo = () => {
    const prev = history.current.pop();
    setCanUndo(history.current.length > 0);
    if (prev) onChangeRef.current(prev);
  };

  const shuffle = () => {
    haptic.thud();
    setShuffles((n) => n + 1);
    apply({ ...randomAvatar(), bubble: latest.current.bubble });
  };

  const groups = groupsFor(category, value);

  return (
    <View style={{ flex: 1 }}>
      <AvatarStage value={value} size={stageSize} shuffles={shuffles} onShuffle={shuffle} onUndo={undo} canUndo={canUndo} />

      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.xxl,
            borderTopRightRadius: radii.xxl,
            borderColor: isDark ? 'rgba(255,255,255,0.06)' : colors.border,
            boxShadow: isDark ? '0px -2px 6px rgba(0,0,0,0.2), 0px -12px 32px rgba(0,0,0,0.35)' : '0px -2px 6px rgba(18,28,64,0.03), 0px -12px 32px rgba(18,28,64,0.06)',
          },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: colors.border }]} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.chips}
          accessibilityRole="tablist"
        >
          {CATEGORIES.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              emoji={c.emoji}
              size="sm"
              role="tab"
              selected={category === c.id}
              onPress={() => setCategory(c.id)}
            />
          ))}
        </ScrollView>

        <ScrollView
          key={category}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 20 }}
          showsVerticalScrollIndicator={false}
        >
          {groups.map((g) =>
            g.kind === 'swatches' ? (
              <SwatchRow key={g.title} group={g} onPick={apply} />
            ) : (
              <TileGrid key={g.title} group={g} onPick={apply} />
            ),
          )}
        </ScrollView>
        {footer}
      </View>
    </View>
  );
}

/* ───────────────────────────── Stage ───────────────────────────── */

function AvatarStage({
  value,
  size,
  shuffles,
  onShuffle,
  onUndo,
  canUndo,
}: {
  value: AvatarConfig;
  size: number;
  shuffles: number;
  onShuffle: () => void;
  onUndo: () => void;
  canUndo: boolean;
}) {
  const { colors, type, isDark, shadows } = useTheme();
  const reduce = useCalmMotion();
  const scale = useSharedValue(1);
  const tilt = useSharedValue(0);
  const spin = useSharedValue(0);
  const key = avatarKey(value);

  useEffect(() => {
    if (reduce) return;
    spin.value = withRepeat(withTiming(360, { duration: 22000, easing: Easing.linear }), -1, false);
  }, [spin, reduce]);

  useEffect(() => {
    if (reduce) return;
    scale.value = withSequence(withTiming(0.97, { duration: DURATION.press, easing: EASE }), withTiming(1, smooth()));
  }, [key, scale, reduce]);

  useEffect(() => {
    if (reduce || shuffles === 0) return;
    // One quiet quarter-turn of the dice-feel, no wobble.
    tilt.value = withSequence(withTiming(-4, { duration: DURATION.fast, easing: EASE }), withTiming(0, smooth()));
  }, [shuffles, tilt, reduce]);

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }, { rotate: `${tilt.value}deg` }] }));
  const orbit = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  const ring = size + 34;
  const accent = colors.accent;

  return (
    <View style={[styles.stage, { height: ring + 26 }]}>
      <View style={styles.stageSide}>
        <PressableScale
          onPress={onUndo}
          disabled={!canUndo}
          feedback="select"
          accessibilityRole="button"
          accessibilityLabel="Undo last change"
          accessibilityState={{ disabled: !canUndo }}
          style={[styles.sideBtn, { backgroundColor: colors.surface, borderColor: colors.border, opacity: canUndo ? 1 : 0.4 }]}
        >
          <Ionicons name="arrow-undo" size={20} color={colors.text} />
        </PressableScale>
        <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Undo</Text>
      </View>

      <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[StyleSheet.absoluteFill, orbit]} pointerEvents="none">
          <Svg width={ring} height={ring}>
            <Circle
              cx={ring / 2}
              cy={ring / 2}
              r={ring / 2 - 2}
              stroke={accent}
              strokeOpacity={0.5}
              strokeWidth={2}
              strokeDasharray="1 9"
              strokeLinecap="round"
              fill="none"
            />
            <Circle cx={ring / 2} cy={3} r={5} fill={colors.accent} />
          </Svg>
        </Animated.View>
        <View
          style={[
            styles.pedestal,
            {
              width: size * 0.7,
              bottom: 2,
              backgroundColor: isDark ? 'rgba(0,0,0,0.5)' : 'rgba(58,45,74,0.14)',
            },
          ]}
        />
        <Animated.View style={pop}>
          <Avatar config={value} size={size} />
        </Animated.View>
      </View>

      <View style={styles.stageSide}>
        <PressableScale
          onPress={onShuffle}
          feedback="none"
          scaleTo={0.88}
          accessibilityRole="button"
          accessibilityLabel="Shuffle"
          accessibilityHint="Rolls a random new look"
          style={[styles.sideBtn, { backgroundColor: colors.accent, boxShadow: shadows.glow }]}
        >
          <Ionicons name="dice" size={22} color={colors.onAccent} />
        </PressableScale>
        <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Shuffle</Text>
      </View>
    </View>
  );
}

/* ───────────────────────────── Options ───────────────────────────── */

function GroupTitle({ children }: { children: string }) {
  const { colors, type } = useTheme();
  return <Text style={[type.overline, { color: colors.subtle, marginTop: 16, marginBottom: 12 }]}>{children}</Text>;
}

function SwatchRow({ group, onPick }: { group: SwatchGroup; onPick: (v: AvatarConfig) => void }) {
  const { colors } = useTheme();
  return (
    <View>
      <GroupTitle>{group.title}</GroupTitle>
      <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={group.title}>
        {group.items.map((s) => {
          const selected = s.id === group.selected;
          return (
            <PressableScale
              key={s.id}
              onPress={() => onPick(s.result)}
              feedback="select"
              scaleTo={0.88}
              accessibilityRole="radio"
              accessibilityLabel={s.label}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              style={[
                styles.swatchRing,
                { borderColor: selected ? (colors.accent) : 'transparent' },
              ]}
            >
              <View style={[styles.swatch, { borderColor: colors.border }]}>
                <LinearGradient
                  colors={s.colors}
                  start={{ x: 0.15, y: 0 }}
                  end={{ x: 0.85, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                {selected ? (
                  <Ionicons name="checkmark" size={18} color={isLight(s.colors[1]) ? '#16141A' : '#FFFFFF'} />
                ) : null}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

function TileGrid({ group, onPick }: { group: TileGroup; onPick: (v: AvatarConfig) => void }) {
  const [width, setWidth] = useState(0);
  const visible = useStaggeredCount(group.items.length, 8);
  const gap = 10;
  const tile = width > 0 ? Math.floor((width - gap * 3) / 4) : 0;

  return (
    <View>
      <GroupTitle>{group.title}</GroupTitle>
      <View
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        style={[styles.grid, { gap }]}
        accessibilityRole="radiogroup"
        accessibilityLabel={group.title}
      >
        {tile > 0
          ? group.items.map((item, i) => (
              <OptionTile
                key={item.id}
                item={item}
                size={tile}
                framing={group.framing}
                selected={item.id === group.selected}
                showLabel={group.showLabels !== false}
                ready={i < visible}
                onPick={onPick}
              />
            ))
          : null}
      </View>
    </View>
  );
}

/** Mounts heavy SVG tiles a few per frame so opening a category never stutters. */
function useStaggeredCount(total: number, batch: number): number {
  const [count, setCount] = useState(Math.min(total, batch));
  useEffect(() => {
    if (count >= total) return;
    const id = requestAnimationFrame(() => setCount((c) => Math.min(total, c + batch)));
    return () => cancelAnimationFrame(id);
  }, [count, total, batch]);
  return count;
}

const OptionTile = memo(
  function OptionTile({
    item,
    size,
    framing,
    selected,
    showLabel,
    ready,
    onPick,
  }: {
    item: TileItem;
    size: number;
    framing: AvatarFraming;
    selected: boolean;
    showLabel: boolean;
    ready: boolean;
    onPick: (v: AvatarConfig) => void;
  }) {
    const { colors, type, isDark } = useTheme();
    const strong = colors.accent;
    const avatarSize = size - 14;

    return (
      <View style={{ width: size, alignItems: 'center' }}>
        <PressableScale
          onPress={() => onPick(item.result)}
          feedback="select"
          scaleTo={0.9}
          accessibilityRole="radio"
          accessibilityLabel={item.label}
          accessibilityState={{ checked: selected }}
          aria-checked={selected}
          style={[
            styles.tile,
            {
              width: size,
              height: size,
              backgroundColor: isDark ? colors.surfaceRaised : colors.surfaceSunken,
              borderColor: selected ? strong : 'transparent',
            },
          ]}
        >
          {ready ? (
            <Animated.View entering={FadeIn.duration(DURATION.base).easing(EASE)}>
              <Avatar config={item.result} size={avatarSize} framing={framing} accessibilityLabel="" />
            </Animated.View>
          ) : (
            <View style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, backgroundColor: colors.border }} />
          )}
          {selected ? (
            <View style={[styles.check, { backgroundColor: strong, borderColor: colors.surface }]}>
              <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
            </View>
          ) : null}
        </PressableScale>
        {showLabel ? (
          <Text
            style={[type.caption, { color: selected ? colors.text : colors.subtle, marginTop: 8 }]}
            numberOfLines={1}
          >
            {item.label}
          </Text>
        ) : null}
      </View>
    );
  },
  (a, b) =>
    a.size === b.size &&
    a.selected === b.selected &&
    a.ready === b.ready &&
    a.framing === b.framing &&
    a.showLabel === b.showLabel &&
    a.item.id === b.item.id &&
    avatarKey(a.item.result) === avatarKey(b.item.result),
);

function isLight(hex: string): boolean {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
}

const styles = StyleSheet.create({
  stage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  stageSide: { width: 72, alignItems: 'center' },
  sideBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  pedestal: { position: 'absolute', height: 16, borderRadius: 999 },
  sheet: { flex: 1, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: 12 },
  chips: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 4, gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchRing: { width: 50, height: 50, borderRadius: 25, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: {
    borderRadius: 22,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
