import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { formatDuration, formatTime } from '@/logic/dates';
import { dayShift, endpointLabel, FlightBadge, lowestFareCents, stopsLabel } from '@/logic/flightSearch';
import { formatCents } from '@/logic/money';
import type { FareId, FlightOption } from '@/models/booking';
import { useTheme } from '@/theme/theme';
import { Dashes } from '../Dashes';
import { PressableScale } from '../PressableScale';
import { SaveButton } from './SaveButton';

/** "+1" / "−1" after an arrival time that lands on another local day. */
function Shift({ n, color }: { n: number; color: string }) {
  const { type } = useTheme();
  if (n === 0) return null;
  return <Text style={[type.micro, { color, marginLeft: 2, marginTop: -6 }]}>{n > 0 ? `+${n}` : `−${-n}`}</Text>;
}

/**
 * One flight as a journey card: take-off and landing times with their airports, a dotted line
 * with a plane between them, how long and how many stops, then the airline beside the price.
 * Shows the cheapest fare unless `fareId` picks one.
 */
export function FlightCard({
  flight,
  badges = [],
  selected = false,
  fareId,
  onPress,
  saved,
  onToggleSave,
}: {
  flight: FlightOption;
  badges?: FlightBadge[];
  selected?: boolean;
  fareId?: FareId;
  onPress?: () => void;
  saved?: boolean;
  /** Shows a heart in the card's top corner (beside the card's button, so both are reachable). */
  onToggleSave?: () => void;
}) {
  const { colors, type, highContrast } = useTheme();
  const fare = fareId ? flight.fares.find((f) => f.id === fareId) : undefined;
  const price = fare ? fare.priceCents : lowestFareCents(flight);
  const shift = dayShift(flight.departDay, flight.arriveDay);
  const topRow = badges.length > 0 || selected;
  // Without a badge row, the heart sits beside the times, so they leave room for it.
  const heartRoom = onToggleSave && !topRow ? { paddingRight: 52 } : null;
  const label =
    `${flight.airline} ${flight.flightNumber}. Leaves ${flight.from.city} at ${formatTime(flight.departTime)}, ` +
    `lands in ${flight.to.city} at ${formatTime(flight.arriveTime)}${shift > 0 ? `, ${shift === 1 ? 'the next day' : `${shift} days later`}` : shift < 0 ? ', the day before' : ''}. ` +
    `${formatDuration(flight.durationMin)}, ${stopsLabel(flight)}. ${fare ? `${fare.name} fare, ` : 'From '}${formatCents(price, { whole: true })} per person.` +
    `${badges.length ? ` ${badges.join(' and ')}.` : ''}${flight.seatsLeft <= 4 ? ` Only ${flight.seatsLeft} ${flight.seatsLeft === 1 ? 'seat' : 'seats'} left.` : ''}`;

  return (
    <View>
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: selected ? colors.primary : highContrast ? colors.outline : colors.border,
          borderWidth: selected || highContrast ? 1.5 : 1,
        },
      ]}
    >
      {topRow ? (
        <View style={[styles.row, { gap: 8, marginBottom: 12, minHeight: onToggleSave ? 40 : undefined, paddingRight: onToggleSave ? 48 : 0 }]}>
          {selected ? (
            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
              <Ionicons name="checkmark" size={12} color={colors.onPrimary} style={{ marginRight: 4 }} />
              <Text style={[type.micro, { color: colors.onPrimary }]}>Chosen</Text>
            </View>
          ) : null}
          {badges.map((b) => (
            <View key={b} style={[styles.badge, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}>
              <Text style={[type.micro, { color: colors.text }]}>{b}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={[styles.spread, heartRoom]}>
        <Text style={[type.h2, { color: colors.text }]}>{formatTime(flight.departTime)}</Text>
        <View style={styles.row}>
          <Text style={[type.h2, { color: colors.text }]}>{formatTime(flight.arriveTime)}</Text>
          <Shift n={shift} color={colors.subtle} />
        </View>
      </View>
      <View style={[styles.spread, heartRoom, { marginTop: 2 }]}>
        <Text style={[type.caption, { color: colors.subtle, flex: 1, marginRight: 12 }]} numberOfLines={1}>
          {endpointLabel(flight.from)}
        </Text>
        <Text style={[type.caption, { color: colors.subtle, flexShrink: 1, textAlign: 'right' }]} numberOfLines={1}>
          {endpointLabel(flight.to)}
        </Text>
      </View>

      <View style={[styles.row, { marginTop: 12 }]}>
        <View style={[styles.dot, { backgroundColor: colors.text }]} />
        <Dashes color={colors.muted} style={{ flex: 1, marginHorizontal: 4 }} />
        <View style={[styles.plane, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="airplane" size={14} color={colors.text} />
        </View>
        <Dashes color={colors.muted} style={{ flex: 1, marginHorizontal: 4 }} />
        <View style={[styles.dot, { borderWidth: 1.5, borderColor: colors.muted }]} />
      </View>
      <Text style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 4 }]}>
        {formatDuration(flight.durationMin)} • {stopsLabel(flight)}
      </Text>

      <Dashes color={colors.border} style={{ marginTop: 12 }} />

      <View style={[styles.spread, { marginTop: 12, alignItems: 'flex-end' }]}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={[type.h3, { color: colors.text }]} numberOfLines={1}>
            {flight.airline}
          </Text>
          <Text style={[type.caption, { color: flight.seatsLeft <= 4 ? colors.warning : colors.subtle, marginTop: 2 }]} numberOfLines={2}>
            {flight.flightNumber}
            {flight.seatsLeft <= 4 ? ` · Only ${flight.seatsLeft} ${flight.seatsLeft === 1 ? 'seat' : 'seats'} left` : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[type.h2, { color: colors.text }]}>{formatCents(price, { whole: true })}</Text>
          <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>{fare ? `${fare.name} · per person` : 'from, per person'}</Text>
        </View>
      </View>
    </PressableScale>
    {onToggleSave ? <SaveButton saved={!!saved} name={`${flight.airline} ${flight.flightNumber}`} onPress={onToggleSave} style={styles.heart} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 20 },
  heart: { position: 'absolute', top: 14, right: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { flexDirection: 'row', alignItems: 'center', minHeight: 24, paddingHorizontal: 8, borderRadius: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  plane: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
