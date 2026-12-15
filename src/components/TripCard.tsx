import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { formatRange, relativeDays, todayIso } from '@/logic/dates';
import { STAGES, tripDayNumber, tripLengthDays } from '@/logic/lifecycle';
import { brand, sand } from '@/theme/colors';
import { COVER_LABELS, covers, tripCover } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import type { TripSummary } from '@/viewmodels/useTrips';
import { AvatarStack } from './AvatarStack';
import { PressableScale } from './PressableScale';

/** "Day 2 of 6", "Starts in 10 days", "Ended 3 days ago". */
export function tripWhen(summary: TripSummary, today = todayIso()): string {
  const { trip, stage } = summary;
  const dayN = tripDayNumber(trip, today);
  if (stage === 'go' && dayN) return `Day ${dayN} of ${tripLengthDays(trip)}`;
  if (stage === 'remember') return `Ended ${relativeDays(today, trip.endDate)}`;
  return `Starts ${relativeDays(today, trip.startDate)}`;
}

/** The country / region part of "Kyoto, Japan". */
export function regionOf(destination: string): string {
  const parts = destination.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? '';
}

/** The dark fade under text on a photo: deep enough that white text reads at 4.5:1 or better. */
export const PHOTO_SCRIM = ['rgba(20,15,10,0)', 'rgba(20,15,10,0.5)', 'rgba(20,15,10,0.88)'] as const;

/**
 * A trip on the home list: the cover photo is the whole card. Its stage sits top-left and the
 * crew top-right; the name (in the serif), dates and "View trip" sit on a dark fade at the bottom.
 * The whole card is one tap target, and it grows with larger text instead of clipping.
 */
export function TripCard({ summary, onPress }: { summary: TripSummary; onPress: () => void }) {
  const { colors, type, highContrast, textScale } = useTheme();
  const { trip, stage, members } = summary;
  const when = tripWhen(summary);

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}, ${trip.destination}. ${STAGES[stage].status}, ${STAGES[stage].label} stage. ${formatRange(trip.startDate, trip.endDate)}. ${when}. ${members.length} ${members.length === 1 ? 'traveler' : 'travelers'}.`}
      accessibilityHint="Opens the trip"
      style={[styles.card, { minHeight: Math.round(280 * textScale), borderWidth: highContrast ? 1.5 : 0, borderColor: colors.outline }]}
    >
      <Image source={tripCover(trip)} placeholder={covers[trip.coverKey]} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} accessibilityLabel={trip.coverUrl ? `Photo of ${trip.destination}` : COVER_LABELS[trip.coverKey]} />
      <LinearGradient colors={PHOTO_SCRIM} locations={[0.3, 0.55, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />

      <View style={styles.top}>
        <View style={styles.badge}>
          <Ionicons name={STAGES[stage].statusIcon} size={14} color={sand.ink} style={{ marginRight: 4 }} />
          <Text style={[type.caption, { color: sand.ink }]}>{STAGES[stage].status}</Text>
        </View>
        <AvatarStack avatars={members.map((m) => m.avatar)} size={28} max={3} borderColor="#FFFFFF" accessibilityLabel={`${members.length} ${members.length === 1 ? 'traveler' : 'travelers'}`} />
      </View>

      <View style={styles.foot}>
        <Text style={[type.h1, { color: '#FFFFFF' }]} numberOfLines={2}>
          {trip.name}
        </Text>
        <View style={styles.row}>
          <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.92)', flex: 1, marginRight: 12 }]}>
            {formatRange(trip.startDate, trip.endDate)} · {when}
          </Text>
          <View style={styles.cta}>
            <Text style={[type.label, { color: sand.espresso }]}>View trip</Text>
            <Ionicons name="arrow-forward" size={16} color={sand.espresso} style={{ marginLeft: 6 }} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, overflow: 'hidden', backgroundColor: brand.inkSoft, justifyContent: 'space-between' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  badge: { flexDirection: 'row', alignItems: 'center', minHeight: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.92)' },
  foot: { padding: 18, paddingTop: 48 },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  cta: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.94)' },
});
