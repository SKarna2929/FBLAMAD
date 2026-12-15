import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { formatDay, formatDuration, formatTime } from '@/logic/dates';
import { endpointLabel, stopsLabel } from '@/logic/flightSearch';
import { formatCents } from '@/logic/money';
import type { FareId, FlightOption } from '@/models/booking';
import { useTheme } from '@/theme/theme';
import { PressableScale } from '../PressableScale';
import { PrimaryButton } from '../PrimaryButton';
import { Sheet } from '../Sheet';

/**
 * A flight up close: every plane and every change of planes on a timeline, then the three fares
 * side by side. Choosing one and tapping the button hands the fare back.
 *
 * Give it `key={flight.id}` so the chosen fare starts fresh for each flight.
 */
export function FlightDetailsSheet({
  flight,
  passengers,
  initialFare = 'saver',
  actionLabel,
  onClose,
  onSelect,
}: {
  flight: FlightOption | null;
  passengers: number;
  initialFare?: FareId;
  actionLabel: string;
  onClose: () => void;
  onSelect: (fareId: FareId) => void;
}) {
  const { colors, type, highContrast } = useTheme();
  const [fareId, setFareId] = useState<FareId>(initialFare);
  if (!flight) return <Sheet visible={false} onClose={onClose} title="">{null}</Sheet>;
  const fare = flight.fares.find((f) => f.id === fareId) ?? flight.fares[0];
  const total = fare.priceCents * passengers;

  return (
    <Sheet
      visible
      onClose={onClose}
      title={`${flight.from.city} to ${flight.to.city}`}
      subtitle={`${flight.airline} · ${formatDuration(flight.durationMin)} · ${stopsLabel(flight)}`}
      footer={
        <View style={styles.footer}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={[type.h3, { color: colors.text }]}>{formatCents(total, { whole: true })}</Text>
            <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>
              {fare.name} for {passengers} {passengers === 1 ? 'traveler' : 'travelers'}
            </Text>
          </View>
          <PrimaryButton label={actionLabel} size="md" onPress={() => onSelect(fare.id)} />
        </View>
      }
    >
      {flight.segments.map((seg, i) => (
        <View key={`${seg.flightNumber}-${i}`}>
          <Stop time={seg.departTime} day={seg.departDay} place={endpointLabel(seg.from)} filled />
          <View style={styles.legRow}>
            <View style={[styles.rail, { backgroundColor: colors.border }]} />
            <Ionicons name="airplane" size={14} color={colors.subtle} style={{ marginRight: 8 }} />
            <Text style={[type.caption, { color: colors.subtle }]}>
              {seg.flightNumber} · {formatDuration(seg.durationMin)}
            </Text>
          </View>
          <Stop time={seg.arriveTime} day={seg.arriveDay} place={endpointLabel(seg.to)} />
          {flight.layovers[i] ? (
            <View accessible style={[styles.layover, { backgroundColor: colors.surfaceRaised }]}>
              <Ionicons name="time-outline" size={16} color={colors.text} style={{ marginRight: 8 }} />
              <Text style={[type.label, { color: colors.text, flex: 1 }]}>
                Change planes in {flight.layovers[i].at.city} · {formatDuration(flight.layovers[i].minutes)}
              </Text>
            </View>
          ) : null}
        </View>
      ))}

      <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 8 }]}>Choose a fare · price per person</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Fare" style={{ gap: 8 }}>
        {flight.fares.map((f) => {
          const on = f.id === fare.id;
          return (
            <PressableScale
              key={f.id}
              onPress={() => setFareId(f.id)}
              feedback="select"
              scaleTo={0.98}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${f.name} fare, ${formatCents(f.priceCents, { whole: true })} per person. ${f.bags}. ${f.changes}. ${f.refundable ? 'Refundable' : 'Not refundable'}.`}
              style={[styles.fare, { backgroundColor: on ? colors.surface : colors.tile, borderColor: on ? colors.primary : highContrast ? colors.outline : colors.glassBorder, borderWidth: on || highContrast ? 1.5 : 1 }]}
            >
              <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? colors.text : colors.muted} style={{ marginRight: 12, marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <View style={styles.spread}>
                  <Text style={[type.h3, { color: colors.text }]}>{f.name}</Text>
                  <Text style={[type.h3, { color: colors.text }]}>{formatCents(f.priceCents, { whole: true })}</Text>
                </View>
                <Text style={[type.caption, { color: colors.subtle, marginTop: 4 }]}>{f.bags}</Text>
                <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>
                  {f.changes} · {f.refundable ? 'Refundable' : 'Not refundable'}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </Sheet>
  );
}

function Stop({ time, day, place, filled = false }: { time: string; day: string; place: string; filled?: boolean }) {
  const { colors, type } = useTheme();
  return (
    <View accessible accessibilityLabel={`${formatTime(time)}, ${formatDay(day)}, ${place}`} style={styles.stop}>
      <View style={[styles.stopDot, filled ? { backgroundColor: colors.text } : { borderWidth: 1.5, borderColor: colors.text }]} />
      <Text style={[type.h3, { color: colors.text, width: 88 }]}>{formatTime(time)}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[type.label, { color: colors.text }]} numberOfLines={1}>
          {place}
        </Text>
        <Text style={[type.caption, { color: colors.subtle }]}>{formatDay(day)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stop: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  stopDot: { width: 12, height: 12, borderRadius: 6, marginRight: 12 },
  legRow: { flexDirection: 'row', alignItems: 'center', minHeight: 32, paddingLeft: 24 },
  rail: { position: 'absolute', left: 5, top: 0, bottom: 0, width: 2 },
  layover: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 12, marginVertical: 8 },
  fare: { flexDirection: 'row', alignItems: 'flex-start', borderRadius: 20, padding: 16 },
});
