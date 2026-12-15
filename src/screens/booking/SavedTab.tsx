import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { FlightCard } from '@/components/booking/FlightCard';
import { FlightDetailsSheet } from '@/components/booking/FlightDetailsSheet';
import { StayCard } from '@/components/booking/StayCard';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { savedForTrip, SavedFlight, SavedStay } from '@/logic/saved';
import type { FareId } from '@/models/booking';
import { addFlightsToPlan } from '@/services/booking';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { useSavedStore } from '@/stores/savedStore';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';
import { announce, BookingHeader, BookingSection, SampleNote, useBookingNav, useBookingTripId } from './bookingShared';
import { StaySheet, useStayActions } from './StaySheet';

/**
 * Saved: the stays and flights this traveler hearted for this trip, to compare side by side. Saving
 * is personal (it stays on the phone); "Add to plan" is what shares a choice with the crew.
 */
export default function SavedTab() {
  const { colors, type } = useTheme();
  const tripId = useBookingTripId();
  const data = useTripData(tripId);
  const navigation = useBookingNav();
  const all = useSavedStore((s) => s.items);
  const toggle = useSavedStore((s) => s.toggle);
  const actions = useStayActions(data?.trip ?? null);
  const [stay, setStay] = useState<SavedStay | null>(null);
  const [flight, setFlight] = useState<SavedFlight | null>(null);
  const { stays, flights } = savedForTrip(all, tripId);

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const addFlight = (fareId: FareId) => {
    if (!flight) return;
    try {
      addFlightsToPlan(data.trip, [{ flight: flight.flight, fareId }], flight.passengers);
      haptic.success();
      toast(`${flight.flight.airline} ${flight.flight.flightNumber} is on the plan as a proposal.`, { tone: 'success' });
      setFlight(null);
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BookingHeader title="Saved" subtitle={data.trip.name} />
      {stays.length + flights.length === 0 ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}>
          <EmptyState
            icon="heart-outline"
            title="Nothing saved yet"
            message="Tap the heart on a stay or a flight to keep it here while you compare."
            action={
              <View style={{ gap: 12, alignSelf: 'stretch' }}>
                <PrimaryButton label="Browse stays" icon="bed-outline" variant="secondary" size="md" onPress={() => navigation.navigate('Stays')} />
                <PrimaryButton label="Search flights" icon="airplane-outline" variant="secondary" size="md" onPress={() => navigation.navigate('Flights')} />
              </View>
            }
          />
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <Text style={[type.bodySm, { color: colors.subtle, marginTop: 8 }]}>Only you see this list. Add a favourite to the plan to share it with the crew.</Text>
          {stays.length ? (
            <BookingSection title={`Stays · ${stays.length}`}>
              <View style={{ gap: 24 }}>
                {stays.map((s) => (
                  <StayCard key={s.listing.id} listing={s.listing} nights={s.nights} saved onToggleSave={() => actions.toggleSave(s.listing, s.query, s.nights)} onPress={() => setStay(s)} />
                ))}
              </View>
            </BookingSection>
          ) : null}
          {flights.length ? (
            <BookingSection title={`Flights · ${flights.length}`}>
              <View style={{ gap: 16 }}>
                {flights.map((f) => (
                  <FlightCard
                    key={f.flight.id}
                    flight={f.flight}
                    saved
                    onToggleSave={() => {
                      toggle(f);
                      announce(`${f.flight.airline} ${f.flight.flightNumber} removed from Saved.`);
                    }}
                    onPress={() => setFlight(f)}
                  />
                ))}
              </View>
            </BookingSection>
          ) : null}
          <SampleNote />
        </ScrollView>
      )}

      <StaySheet trip={data.trip} stay={stay} onClose={() => setStay(null)} />
      <FlightDetailsSheet key={flight?.flight.id ?? 'none'} flight={flight?.flight ?? null} passengers={flight?.passengers ?? 1} initialFare="saver" actionLabel="Add to plan" onClose={() => setFlight(null)} onSelect={addFlight} />
    </View>
  );
}
