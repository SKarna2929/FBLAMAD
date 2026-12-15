import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { SwipeCard, SwipeDecision } from '@/models';
import { CATEGORY_INFO } from '@/data/catalog';
import { formatDuration } from '@/logic/dates';
import { costSymbol, formatCents } from '@/logic/money';
import { DURATION, EASE, GLIDE } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { CardArt } from './CardArt';
import { IconButton } from './IconButton';

/**
 * Swipe to Shape deck. Right = yes, left = no, up = must-do. Every gesture has a visible button
 * twin (and a screen-reader action), so nobody has to swipe; with Reduce Motion on, cards change
 * without flying.
 */
interface Props {
  cards: SwipeCard[];
  onSwipe: (card: SwipeCard, decision: SwipeDecision) => void;
  onUndo?: () => void;
  canUndo: boolean;
  onVeto: (card: SwipeCard) => void;
  /** Extra badges under a card (needs conflicts, comfort-zone stretch). */
  badges?: (card: SwipeCard) => ReactNode;
  memberCount: number;
}

export function SwipeDeck({ cards, onSwipe, onUndo, canUndo, onVeto, badges, memberCount }: Props) {
  const { colors, type, touch } = useTheme();
  const top = cards[0];
  const next = cards[1];

  return (
    <View>
      <View style={{ height: 470 }}>
        {next ? (
          <View style={[StyleSheet.absoluteFill, { transform: [{ scale: 0.95 }, { translateY: 14 }], opacity: 0.7 }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <CardFace card={next} memberCount={memberCount} />
          </View>
        ) : null}
        {top ? <TopCard key={top.id} card={top} onSwipe={onSwipe} badges={badges?.(top)} memberCount={memberCount} /> : null}
      </View>

      <View style={styles.buttons}>
        <IconButton icon="arrow-undo" accessibilityLabel="Undo last swipe" onPress={() => onUndo?.()} disabled={!canUndo} size={touch} />
        <RoundAction icon="close" label="No" tint={colors.danger} onPress={() => top && onSwipe(top, 'no')} disabled={!top} />
        <RoundAction icon="star" label="Must-do" tint={colors.accent} big onPress={() => top && onSwipe(top, 'must')} disabled={!top} />
        <RoundAction icon="heart" label="Yes" tint={colors.success} onPress={() => top && onSwipe(top, 'yes')} disabled={!top} />
        <IconButton icon="ban" accessibilityLabel="Use a veto on this card" onPress={() => top && onVeto(top)} disabled={!top} size={touch} />
      </View>
      <Text style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 8 }]}>
        Swipe right for yes, left for no, up for a must-do · your answers are private
      </Text>
    </View>
  );
}

function RoundAction({ icon, label, tint, onPress, disabled, big }: { icon: keyof typeof Ionicons.glyphMap; label: string; tint: string; onPress: () => void; disabled?: boolean; big?: boolean }) {
  const { colors, type } = useTheme();
  const size = big ? 72 : 60;
  return (
    <View style={{ alignItems: 'center' }}>
      <IconButtonCircle size={size} tint={tint} icon={icon} onPress={onPress} disabled={disabled} label={label} />
      <Text style={[type.caption, { color: colors.text, marginTop: 4 }]}>{label}</Text>
    </View>
  );
}

function IconButtonCircle({ size, tint, icon, onPress, disabled, label }: { size: number; tint: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ opacity: disabled ? 0.4 : 1 }}>
      <IconButton icon={icon} accessibilityLabel={label} onPress={onPress} disabled={disabled} size={size} style={{ borderRadius: size / 2, borderWidth: 2, borderColor: tint, backgroundColor: colors.surface }} />
    </View>
  );
}

function TopCard({ card, onSwipe, badges, memberCount }: { card: SwipeCard; onSwipe: (c: SwipeCard, d: SwipeDecision) => void; badges?: ReactNode; memberCount: number }) {
  const { width } = useWindowDimensions();
  const reduce = useCalmMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const threshold = width * 0.28;

  const finish = (decision: SwipeDecision) => onSwipe(card, decision);

  const pan = Gesture.Pan()
    .enabled(!reduce)
    .onUpdate((e) => {
      x.value = e.translationX;
      y.value = e.translationY;
    })
    .onEnd((e) => {
      const up = y.value < -140 && Math.abs(x.value) < width * 0.3;
      const right = x.value > threshold || e.velocityX > 900;
      const left = x.value < -threshold || e.velocityX < -900;
      if (up) {
        y.value = withTiming(-900, { duration: 240, easing: EASE }, (done) => {
          if (done) scheduleOnRN(finish, 'must');
        });
      } else if (right || left) {
        x.value = withTiming((right ? 1 : -1) * width * 1.4, { duration: 240, easing: EASE }, (done) => {
          if (done) scheduleOnRN(finish, right ? 'yes' : 'no');
        });
      } else {
        x.value = withTiming(0, GLIDE);
        y.value = withTiming(0, GLIDE);
      }
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotate: `${interpolate(x.value, [-width, 0, width], [-14, 0, 14], Extrapolation.CLAMP)}deg` },
    ],
  }));
  const yesStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, threshold], [0, 1], Extrapolation.CLAMP) }));
  const noStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-threshold, 0], [1, 0], Extrapolation.CLAMP) }));
  const mustStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [-140, 0], [1, 0], Extrapolation.CLAMP) }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        entering={reduce ? undefined : FadeIn.duration(DURATION.base).easing(EASE)}
        style={[StyleSheet.absoluteFill, cardStyle]}
        accessible
        accessibilityLabel={describe(card)}
        accessibilityHint="Swipe right for yes, left for no, up for must-do, or use the buttons below."
        accessibilityActions={[
          { name: 'yes', label: 'Yes' },
          { name: 'no', label: 'No' },
          { name: 'must', label: 'Must-do' },
        ]}
        onAccessibilityAction={(e) => finish(e.nativeEvent.actionName as SwipeDecision)}
      >
        <CardFace card={card} badges={badges} memberCount={memberCount} />
        <Stamp style={yesStyle} text="YES" color="#10B981" rotate="-12deg" side="left" />
        <Stamp style={noStyle} text="NOPE" color="#F87171" rotate="12deg" side="right" />
        <Stamp style={mustStyle} text="MUST-DO" color="#F59E0B" rotate="0deg" side="center" />
      </Animated.View>
    </GestureDetector>
  );
}

function Stamp({ style, text, color, rotate, side }: { style: object; text: string; color: string; rotate: string; side: 'left' | 'right' | 'center' }) {
  const { type } = useTheme();
  const pos = side === 'left' ? { left: 24 } : side === 'right' ? { right: 24 } : { alignSelf: 'center' as const, left: 0, right: 0 };
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 36, alignItems: 'center' }, pos, style]}>
      <Text style={[type.h1, { borderWidth: 4, borderColor: color, color, paddingHorizontal: 12, borderRadius: 12, transform: [{ rotate }], backgroundColor: 'rgba(0,0,0,0.35)', overflow: 'hidden' }]}>
        {text}
      </Text>
    </Animated.View>
  );
}

function describe(card: SwipeCard): string {
  const cost = card.estCostCents === 0 ? 'free' : card.costModel === 'shared' ? `${formatCents(card.estCostCents, { whole: true })} shared by the group` : `about ${formatCents(card.estCostCents, { whole: true })} each`;
  return `${card.title}. ${CATEGORY_INFO[card.category].label}. ${formatDuration(card.durationMin)}, ${cost}. ${card.description ?? ''}`;
}

export function CardFace({ card, badges, memberCount }: { card: SwipeCard; badges?: ReactNode; memberCount: number }) {
  const { colors, type, radii, isDark, shadows } = useTheme();
  const perPerson = card.costModel === 'shared' ? Math.ceil(card.estCostCents / Math.max(1, memberCount)) : card.estCostCents;
  return (
    <View
      style={{
        flex: 1,
        borderRadius: radii.xxl,
        backgroundColor: colors.surface,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255,255,255,0.08)' : colors.border,
        boxShadow: shadows.card,
      }}
    >
      {card.imageUrl ? (
        <View style={{ width: '100%', height: 210 }}>
          <Image source={{ uri: card.imageUrl }} style={{ width: '100%', height: 210 }} contentFit="cover" transition={200} accessible={false} alt="" />
          <Text style={[type.micro, { position: 'absolute', right: 8, bottom: 8, color: 'rgba(255,255,255,0.85)', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 }]}>Photo: Wikimedia Commons</Text>
        </View>
      ) : (
        <CardArt category={card.category} emoji={card.emoji} size={210} radius={0} platform={card.source.platform} style={{ width: '100%' }} />
      )}
      <View style={{ padding: 16, flex: 1 }}>
        <Text style={[type.overline, { color: colors.accentText }]}>
          {CATEGORY_INFO[card.category].emoji} {CATEGORY_INFO[card.category].label}
          {card.source.kind !== 'catalog' ? (card.source.kind === 'link' ? ' · from a link' : ' · added by the crew') : ''}
        </Text>
        <Text style={[type.h1, { color: colors.text, marginTop: 8 }]} numberOfLines={2}>
          {card.title}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <Meta icon="time-outline" text={formatDuration(card.durationMin)} />
          <Meta icon="cash-outline" text={card.estCostCents === 0 ? 'Free' : `${costSymbol(perPerson)} · ~${formatCents(perPerson, { whole: true })}/person`} />
          {card.location?.name ? <Meta icon="location-outline" text={card.location.name} /> : null}
        </View>
        {card.description ? (
          <Text style={[type.bodySm, { color: colors.subtle, marginTop: 12 }]} numberOfLines={3}>
            {card.description}
          </Text>
        ) : null}
        {badges ? <View style={{ marginTop: 12, gap: 8 }}>{badges}</View> : null}
      </View>
    </View>
  );
}

function Meta({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceRaised, paddingHorizontal: 12, minHeight: 28, borderRadius: 14 }}>
      <Ionicons name={icon} size={13} color={colors.subtle} style={{ marginRight: 4 }} />
      <Text style={[type.caption, { color: colors.text }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, paddingHorizontal: 4 },
});
