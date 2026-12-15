import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlightCard } from '@/components/booking/FlightCard';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { formatDay, weekday } from '@/logic/dates';
import { chosenLegs, draftReady, draftTotals, fareOf } from '@/logic/flightBooking';
import { formatCents } from '@/logic/money';
import type { FlightLeg, FlightSelection } from '@/models/booking';
import type { RootScreenProps } from '@/navigation/types';
import { addFlightsToPlan, bookingProvider } from '@/services/booking';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { useFlightDraft } from '@/stores/flightDraftStore';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

/**
 * The last step: both legs with their fares, what it comes to per person and for everyone, and
 * the button that puts the flights on the trip's plan for the crew to see.
 */
export default function FlightReviewScreen({ navigation, route }: RootScreenProps<'FlightReview'>) {
  const { colors, type } = useTheme();
  const insets = useSafeAreaInsets();
  const { tripId } = route.params;
  const data = useTripData(tripId);
  const draft = useFlightDraft();

  if (!data || draft.tripId !== tripId || !draftReady(draft) || !draft.form) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8, paddingHorizontal: 24 }}>
        <IconButton icon="chevron-back" accessibilityLabel="Back" onPress={() => navigation.goBack()} />
        <EmptyState icon="airplane-outline" title="Pick your flights first" message="Choose an outbound flight (and a return, for a round trip) to review them here." />
      </View>
    );
  }

  const { form } = draft;
  const totals = draftTotals(draft);
  const legs: { leg: FlightLeg; title: string; sel: FlightSelection }[] = [
    { leg: 'out', title: form.tripType === 'round' ? 'Outbound' : 'One way', sel: draft.outbound! },
    ...(form.tripType === 'round' && draft.inbound ? [{ leg: 'back' as const, title: 'Return', sel: draft.inbound }] : []),
  ];
  const who = `${form.passengers} ${form.passengers === 1 ? 'traveler' : 'travelers'}`;

  /** Go back to an earlier screen in this flow if it's in the stack, else open it fresh. */
  const backTo = (leg: FlightLeg) => {
    const routes = navigation.getState().routes;
    const idx = routes.findIndex((r) => r.name === 'FlightResults' && (r.params as { leg?: FlightLeg } | undefined)?.leg === leg);
    if (idx >= 0) navigation.pop(routes.length - 1 - idx);
    else navigation.push('FlightResults', { tripId, leg });
  };

  const add = () => {
    try {
      const saved = addFlightsToPlan(data.trip, chosenLegs(draft), form.passengers);
      haptic.success();
      toast(`${saved.length === 1 ? 'Your flight is' : 'Both flights are'} on the plan as ${saved.length === 1 ? 'a proposal' : 'proposals'}.`, { tone: 'success' });
      draft.dispatch({ type: 'reset' });
      const routes = navigation.getState().routes;
      // Back to the booking section (its Flights tab shows the new flights), else the trip page.
      const bookIdx = routes.findIndex((r) => r.name === 'Book');
      const tripIdx = bookIdx >= 0 ? bookIdx : routes.findIndex((r) => r.name === 'TripOverview');
      if (tripIdx >= 0) navigation.pop(routes.length - 1 - tripIdx);
      else navigation.navigate('TripOverview', { tripId });
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: 24 }}>
        <TopBar title="Review flights" subtitle={data.trip.name} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {legs.map(({ leg, title, sel }) => {
          const fare = fareOf(sel);
          return (
            <View key={leg} style={{ marginBottom: 24 }}>
              <View style={styles.legHead}>
                <Text accessibilityRole="header" style={[type.h2, { color: colors.text, flex: 1 }]}>
                  {title}
                </Text>
                <Text style={[type.label, { color: colors.subtle }]}>
                  {weekday(sel.flight.departDay).slice(0, 3)}, {formatDay(sel.flight.departDay)}
                </Text>
              </View>
              <FlightCard flight={sel.flight} fareId={sel.fareId} onPress={() => backTo(leg)} />
              <View style={styles.fareRow}>
                <Text style={[type.caption, { color: colors.subtle, flex: 1, marginRight: 12 }]}>
                  {fare.name}: {fare.bags} · {fare.changes}
                </Text>
                <Text accessibilityRole="button" onPress={() => backTo(leg)} style={[type.label, styles.change, { color: colors.text }]}>
                  Change
                </Text>
              </View>
            </View>
          );
        })}

        <Card>
          <Text style={[type.overline, { color: colors.subtle, marginBottom: 8 }]}>Price</Text>
          {legs.map(({ leg, title, sel }) => (
            <PriceRow key={leg} label={`${title} · ${fareOf(sel).name} × ${form.passengers}`} value={formatCents((leg === 'out' ? totals.outboundEach : totals.inboundEach) * form.passengers)} />
          ))}
          <View style={[styles.rule, { backgroundColor: colors.border }]} />
          <PriceRow label={`Total for ${who}`} value={formatCents(totals.total)} strong />
          <PriceRow label="Each traveler" value={formatCents(totals.perPerson)} />
        </Card>

        <Text style={[type.caption, { color: colors.subtle, marginTop: 12 }]}>
          On the plan, each flight shows its fare per person, so everyone can see what their own seat costs.
        </Text>
        {bookingProvider.sample ? (
          <View style={{ marginTop: 12 }}>
            <InlineError tone="info" message="Sample flights: adding them puts them on the trip plan as proposals for the crew. Nothing is booked or paid." />
          </View>
        ) : null}
      </ScrollView>

      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
        <CtaBar>
          <PrimaryButton label="Add to plan" icon="add" onPress={add} accessibilityHint="Adds these flights to the trip plan as proposals. Nothing is booked or paid." />
        </CtaBar>
      </View>
    </View>
  );
}

function PriceRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  const { colors, type } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.priceRow}>
      <Text style={[strong ? type.h3 : type.body, { color: strong ? colors.text : colors.subtle, flex: 1, marginRight: 12 }]}>{label}</Text>
      <Text style={[strong ? type.h3 : type.body, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legHead: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 12 },
  fareRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, paddingHorizontal: 4 },
  change: { textDecorationLine: 'underline', paddingVertical: 12, paddingLeft: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 8 },
});
