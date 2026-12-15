import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { StayCard } from '@/components/booking/StayCard';
import { PressableScale } from '@/components/PressableScale';
import { formatRange } from '@/logic/dates';
import { formatCents } from '@/logic/money';
import type { StayListing } from '@/models/booking';
import { useTheme } from '@/theme/theme';
import { useStaySearch } from '@/viewmodels/useStaySearch';
import { useTripData } from '@/viewmodels/useTripData';
import { BookingHeader, BookingSection, bookedItems, PlanRow, SampleNote, useBookingNav, useBookingTripId } from './bookingShared';
import { StaySheet, useStayActions } from './StaySheet';

/**
 * Explore: the booking section's front page. The trip in one line, two ways in (flights, stays),
 * what the crew has already put on the plan, and a few top-rated stays to start from.
 */
export default function ExploreTab() {
  const { colors, type } = useTheme();
  const tripId = useBookingTripId();
  const data = useTripData(tripId);
  const search = useStaySearch(data);
  const actions = useStayActions(data?.trip ?? null);
  const navigation = useBookingNav();
  const [open, setOpen] = useState<StayListing | null>(null);
  const top = useMemo(() => [...search.visible].sort((a, b) => b.rating - a.rating).slice(0, 3), [search.visible]);

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  const { trip, members, items } = data;
  const dest = trip.destination.split(',')[0].trim();
  const booked = bookedItems(items);
  const cheapest = search.visible.length ? Math.min(...search.visible.map((l) => l.nightlyCents)) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BookingHeader title="Book" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <Text style={[type.display, { color: colors.text }]}>{trip.name}</Text>
        <Text style={[type.body, { color: colors.subtle, marginTop: 8 }]}>
          {formatRange(trip.startDate, trip.endDate)} · {members.length} {members.length === 1 ? 'traveler' : 'travelers'}
        </Text>

        <View style={{ marginTop: 32, gap: 12 }}>
          <Entry icon="airplane-outline" title="Flights" detail={`Round trip or one way to ${dest}`} onPress={() => navigation.navigate('Flights')} />
          <Entry
            icon="bed-outline"
            title="Stays"
            detail={search.status === 'ready' && cheapest != null ? `${search.visible.length} hotels and rentals · from ${formatCents(cheapest, { whole: true })} a night` : `Hotels and rentals in ${dest}`}
            onPress={() => navigation.navigate('Stays')}
          />
        </View>

        <BookingSection title="On the plan">
          {booked.flights.length + booked.stays.length ? (
            [...booked.flights, ...booked.stays].map((i) => <PlanRow key={i.id} item={i} />)
          ) : (
            <Text style={[type.bodySm, { color: colors.subtle }]}>Nothing chosen yet. Flights and stays you add show here for the whole crew.</Text>
          )}
        </BookingSection>

        {top.length && search.query ? (
          <BookingSection title={`Top rated in ${dest}`}>
            <View style={{ gap: 24 }}>
              {top.map((l) => (
                <StayCard key={l.id} listing={l} nights={search.nights} saved={actions.saved(l.id)} onToggleSave={() => actions.toggleSave(l, search.query!, search.nights)} onPress={() => setOpen(l)} />
              ))}
            </View>
          </BookingSection>
        ) : null}

        <SampleNote />
      </ScrollView>

      <StaySheet trip={trip} stay={open && search.query ? { listing: open, query: search.query, nights: search.nights } : null} onClose={() => setOpen(null)} />
    </View>
  );
}

function Entry({ icon, title, detail, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string; onPress: () => void }) {
  const { colors, type, highContrast } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.99}
      feedback="select"
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      style={[styles.entry, { borderColor: highContrast ? colors.outline : colors.border, borderWidth: highContrast ? 1.5 : 1 }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.surfaceRaised }]}>
        <Ionicons name={icon} size={22} color={colors.text} />
      </View>
      <View style={{ flex: 1, marginHorizontal: 16 }}>
        <Text style={[type.h3, { color: colors.text }]}>{title}</Text>
        <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, padding: 16, minHeight: 80 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
