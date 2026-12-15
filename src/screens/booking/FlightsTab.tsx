import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { FlightSearchModal } from '@/components/booking/FlightSearchModal';
import { SearchSummary } from '@/components/booking/SearchSummary';
import { PrimaryButton } from '@/components/PrimaryButton';
import { formatDay } from '@/logic/dates';
import { endpointShort } from '@/logic/flightSearch';
import { savedForTrip } from '@/logic/saved';
import { useSavedStore } from '@/stores/savedStore';
import { useTheme } from '@/theme/theme';
import { useFlightForm } from '@/viewmodels/useFlightForm';
import { useTripData } from '@/viewmodels/useTripData';
import { BookingHeader, BookingSection, bookedItems, PlanRow, SampleNote, useBookingNav, useBookingTripId } from './bookingShared';

const CABIN_NAMES = { economy: 'Economy', premium: 'Premium', business: 'Business' } as const;

/**
 * Flights: one compact search field that opens the step-by-step search, then what is already on
 * the plan. Results and review open as their own screens, as before.
 */
export default function FlightsTab() {
  const { colors, type } = useTheme();
  const tripId = useBookingTripId();
  const data = useTripData(tripId);
  const vm = useFlightForm(data);
  const navigation = useBookingNav();
  const savedCount = useSavedStore((s) => savedForTrip(s.items, tripId).flights.length);
  const [open, setOpen] = useState(false);
  const { form, problem } = vm;

  const run = () => {
    setOpen(false);
    vm.rememberFrom();
    navigation.navigate('FlightResults', { tripId, leg: 'out' });
  };

  const title = form?.from && form.to ? `${endpointShort(form.from)} → ${endpointShort(form.to)}` : 'Where are you flying?';
  const detail = form
    ? `${form.tripType === 'round' ? `${formatDay(form.departDay)} – ${formatDay(form.returnDay)}` : `One way · ${formatDay(form.departDay)}`} · ${form.passengers} ${form.passengers === 1 ? 'traveler' : 'travelers'} · ${CABIN_NAMES[form.cabin]}`
    : undefined;
  const booked = data ? bookedItems(data.items).flights : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BookingHeader title="Flights" subtitle={data?.trip.name} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <SearchSummary icon="airplane-outline" title={title} detail={detail} onPress={() => setOpen(true)} hint="Opens the flight search, one step at a time" />

        {form ? (
          <View style={{ marginTop: 24 }}>
            {problem ? (
              <Text style={[type.bodySm, { color: colors.subtle }]}>{form.from ? problem : 'Tap the search field to choose where you’re flying from, when, and who’s coming.'}</Text>
            ) : (
              <PrimaryButton label="Show flights" trailingIcon="arrow-forward" onPress={run} accessibilityHint="Shows flights for this search" />
            )}
          </View>
        ) : null}

        <BookingSection title="On the plan">
          {booked.length ? booked.map((i) => <PlanRow key={i.id} item={i} />) : <Text style={[type.bodySm, { color: colors.subtle }]}>No flights yet. Flights you add show here for the whole crew.</Text>}
        </BookingSection>

        {savedCount ? (
          <BookingSection title="Saved">
            <PrimaryButton label={`${savedCount} saved ${savedCount === 1 ? 'flight' : 'flights'}`} icon="heart-outline" variant="secondary" size="md" onPress={() => navigation.navigate('Saved')} />
          </BookingSection>
        ) : null}

        <SampleNote />
      </ScrollView>

      <FlightSearchModal visible={open} vm={vm} onClose={() => setOpen(false)} onSearch={run} />
    </View>
  );
}
