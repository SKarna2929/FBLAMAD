import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';

import { AvatarStack } from '@/components/AvatarStack';
import { IconButton } from '@/components/IconButton';
import { PhotoFill, useTripPhoto } from '@/components/PlacePhoto';
import { PressableScale } from '@/components/PressableScale';
import { TourTarget } from '@/components/tour/TourTarget';
import { tripWhen } from '@/components/tripLook';
import { formatRange } from '@/logic/dates';
import { lastActive, likersOf, lovedLine, timeAgo, TRIP_LIKE, TripBundle } from '@/logic/homeFeed';
import { STAGES } from '@/logic/lifecycle';
import { haptic } from '@/services/haptics';
import { useTheme } from '@/theme/theme';
import type { TripSummary } from '@/viewmodels/useTrips';

const PHOTO_H = 268;
/** How far the info panel comes up over the photo, and the tab that holds the ⋮ button. */
const LIP = 28;
const TAB = 56;
const CURVE = 22;

interface Props {
  summary: TripSummary;
  bundle: TripBundle;
  uid: string;
  now: number;
  /** The trip the Plan, Budget and Feed tabs show. */
  current: boolean;
  /** Puts the tour's "open a trip" marker on this one. */
  tour?: boolean;
  onOpen: () => void;
  onFollow: () => void;
  onMore: () => void;
  onShare: () => void;
  onChat: () => void;
  onLove: () => void;
}

/**
 * A trip as a post: its photo, with the info panel cut into it around the ⋮ button; when the crew was
 * last active, who's going, who loves it, and share / chat / love.
 */
export function TripPost({ summary, bundle, uid, now, current, tour, onOpen, onFollow, onMore, onShare, onChat, onLove }: Props) {
  const { colors, type, shadows, isDark, highContrast } = useTheme();
  const { trip, stage, members } = summary;
  const photo = useTripPhoto(trip);
  const likers = likersOf(bundle.members, TRIP_LIKE);
  const loved = likers.some((m) => m.uid === uid);
  const line = lovedLine(likers, uid);
  const when = tripWhen(summary);
  const active = timeAgo(lastActive(bundle), now);
  const crew = `${members.length} ${members.length === 1 ? 'traveler' : 'travelers'}`;
  const panel = isDark ? colors.surfaceRaised : colors.surface;

  const face = (
    <Pressable
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}, ${trip.destination}. ${STAGES[stage].status}. ${formatRange(trip.startDate, trip.endDate)}. ${when}. Last active ${active}. ${crew}.${line ? ` ${line}.` : ''}`}
      accessibilityHint="Opens the trip"
      style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
    >
      <View style={styles.photo}>
        <PhotoFill source={photo} label={`Photo of ${trip.destination}`} />
      </View>
      <View style={[styles.panel, { backgroundColor: panel }]}>
        <View style={styles.row}>
          <Ionicons name={STAGES[stage].statusIcon} size={14} color={colors.subtle} />
          <Text style={[type.caption, { color: colors.subtle, flex: 1, marginLeft: 6 }]}>
            {STAGES[stage].status} · Active {active.toLowerCase()}
          </Text>
        </View>
        <Text numberOfLines={2} style={[type.h1, { color: colors.text, marginTop: 4 }]}>
          {trip.name}
        </Text>
        <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>
          {formatRange(trip.startDate, trip.endDate)} · {when}
        </Text>
        {line ? (
          <View style={[styles.row, { marginTop: 8 }]}>
            <Ionicons name="heart" size={14} color={colors.danger} />
            <Text style={[type.caption, { color: colors.text, flex: 1, marginLeft: 6 }]}>{line}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );

  return (
    <View style={[styles.card, { backgroundColor: panel, boxShadow: isDark ? undefined : shadows.card }]}>
      <View style={[styles.clip, { borderWidth: highContrast ? 1.5 : 0, borderColor: colors.outline }]}>
        {tour ? <TourTarget id="trips.card">{face}</TourTarget> : face}

        <View pointerEvents="none" aria-hidden style={[styles.tab, { backgroundColor: panel }]} />
        <Notch color={panel} style={{ right: TAB + 7, top: PHOTO_H - LIP - CURVE + 1 }} />
        <Notch color={panel} style={{ right: -1, top: PHOTO_H - LIP - TAB - CURVE + 1 }} />
        <IconButton icon="ellipsis-vertical" size={44} accessibilityLabel={`More for ${trip.name}`} onPress={onMore} style={styles.more} />

        <IconButton
          icon={current ? 'bookmark' : 'bookmark-outline'}
          variant="photo"
          size={44}
          accessibilityLabel={current ? `${trip.name} is the trip in your Plan, Budget and Feed tabs` : `Show ${trip.name} in your Plan, Budget and Feed tabs`}
          onPress={onFollow}
          style={styles.follow}
        />

        <View style={styles.foot}>
          <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
            <AvatarStack avatars={members.map((m) => m.avatar)} size={30} max={3} borderColor={panel} accessibilityLabel={crew} />
          </View>
          <Action icon="arrow-redo" name="Share" accessibilityLabel={`Share ${trip.name}`} onPress={onShare} />
          <Action icon="chatbubble-ellipses" name="Chat" accessibilityLabel={`Open the ${trip.name} chat, ${bundle.messages.length} ${bundle.messages.length === 1 ? 'message' : 'messages'}`} onPress={onChat} />
          <Action icon={loved ? 'heart' : 'heart-outline'} name={loved ? 'Loved' : 'Love'} on={loved} accessibilityLabel={`Love ${trip.name}`} selected={loved} onPress={onLove} />
        </View>
      </View>
    </View>
  );
}

/** A round action. With stronger contrast or Easy mode its name is written underneath. */
function Action({ icon, name, on, selected, accessibilityLabel, onPress }: { icon: keyof typeof Ionicons.glyphMap; name: string; on?: boolean; selected?: boolean; accessibilityLabel: string; onPress: () => void }) {
  const { colors, type, highContrast, touch } = useTheme();
  return (
    <PressableScale onPress={onPress} feedback={selected === undefined ? 'tap' : 'select'} scaleTo={0.88} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={selected === undefined ? undefined : { selected }} style={{ alignItems: 'center' }}>
      <View style={[styles.action, { width: touch, height: touch, borderRadius: touch / 2, backgroundColor: on ? colors.dangerSoft : colors.primary }]}>
        <Ionicons name={icon} size={20} color={on ? colors.danger : colors.onPrimary} />
      </View>
      {highContrast ? <Text style={[type.micro, { color: colors.text, marginTop: 4 }]}>{name}</Text> : null}
    </PressableScale>
  );
}

/** The inside corner where the panel curves up into the photo. */
function Notch({ color, style }: { color: string; style: { right: number; top: number } }) {
  return (
    <View pointerEvents="none" aria-hidden style={[styles.notch, style]}>
      <Svg width={CURVE + 0.5} height={CURVE + 0.5} viewBox="0 0 22 22">
        <Path d="M22 0 V22 H0 A22 22 0 0 0 22 0 Z" fill={color} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 32 },
  // Its bottom-right corner is hidden behind the ⋮ tab; cutting it off keeps it from showing at the card's edge.
  photo: { height: PHOTO_H, overflow: 'hidden', borderBottomRightRadius: TAB + 8 },
  clip: { borderRadius: 32, overflow: 'hidden' },
  // One point past the edge, so no sliver of photo shows between pixels.
  panel: { marginTop: -LIP, marginRight: -1, borderTopLeftRadius: 28, paddingLeft: 20, paddingRight: 21, paddingTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  tab: { position: 'absolute', right: -1, top: PHOTO_H - LIP - TAB, width: TAB + 9, height: TAB + 2, borderTopLeftRadius: 28 },
  notch: { position: 'absolute', width: CURVE + 0.5, height: CURVE + 0.5 },
  more: { position: 'absolute', right: 8, top: PHOTO_H - LIP - TAB + 10 },
  follow: { position: 'absolute', left: 16, top: 16 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18 },
  action: { alignItems: 'center', justifyContent: 'center' },
});
