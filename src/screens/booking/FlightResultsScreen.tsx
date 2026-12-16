import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { FlightCard } from '@/components/booking/FlightCard';
import { FlightDetailsSheet } from '@/components/booking/FlightDetailsSheet';
import { Chip } from '@/components/Chip';
import { DayStrip } from '@/components/DayStrip';
import { EmptyState, ErrorView } from '@/components/EmptyState';
import { IconButton } from '@/components/IconButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Segmented } from '@/components/Segmented';
import { Sheet } from '@/components/Sheet';
import { TopBar } from '@/components/TopBar';
import { formatDay, todayIso, weekday } from '@/logic/dates';
import { activeFlightFilterCount, DEFAULT_FLIGHT_FILTERS, endpointShort, flightWindow, WINDOWS } from '@/logic/flightSearch';
import { formatCents } from '@/logic/money';
import type { DepartWindow, FareId, FlightOption, FlightSort, FlightStops } from '@/models/booking';
import type { RootScreenProps } from '@/navigation/types';
import { isSaved } from '@/logic/saved';
import { useFlightDraft } from '@/stores/flightDraftStore';
import { useSavedStore } from '@/stores/savedStore';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { useFlightResults } from '@/viewmodels/useFlightResults';
import { useTripData } from '@/viewmodels/useTripData';
import { announce } from './bookingShared';

const STOPS: { id: FlightStops; label: string }[] = [
  { id: 'any', label: 'Any stops' },
  { id: 'nonstop', label: 'Nonstop only' },
  { id: 'max1', label: '1 stop or fewer' },
];
const SORTS: { id: FlightSort; label: string }[] = [
  { id: 'best', label: 'Best' },
  { id: 'price', label: 'Price' },
  { id: 'duration', label: 'Fastest' },
  { id: 'departure', label: 'Earliest' },
];
const WINDOW_IDS = ['any', 'night', 'morning', 'afternoon', 'evening'] as const;

/**
 * Flights for one leg of the trip. A date strip moves the day, a filters sheet narrows the list,
 * and tapping a flight opens its details to pick a fare. Choosing the outbound of a round trip
 * goes on to the return; choosing the last leg goes on to review.
 */
export default function FlightResultsScreen({ navigation, route }: RootScreenProps<'FlightResults'>) {
  useScreenTips('flightResults');
  const { colors, type } = useTheme();
  const insets = useSafeAreaInsets();
  const { tripId, leg } = route.params;
  const data = useTripData(tripId);
  const draftTrip = useFlightDraft((s) => s.tripId);
  const form = useFlightDraft((s) => s.form);
  const chosen = useFlightDraft((s) => (leg === 'out' ? s.outbound : s.inbound));
  const dispatch = useFlightDraft((s) => s.dispatch);
  const results = useFlightResults(leg);
  const [open, setOpen] = useState<FlightOption | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const savedItems = useSavedStore((s) => s.items);
  const toggleSaved = useSavedStore((s) => s.toggle);
  const hydrateSaved = useSavedStore((s) => s.hydrate);
  useEffect(() => {
    void hydrateSaved();
  }, [hydrateSaved]);

  if (!data || draftTrip !== tripId || !form?.from || !form.to) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8, paddingHorizontal: 24 }}>
        <IconButton icon="chevron-back" accessibilityLabel="Back" onPress={() => navigation.goBack()} />
        <EmptyState icon="airplane-outline" title="Start a flight search" message="Pick where you’re flying from and to first." />
      </View>
    );
  }

  const round = form.tripType === 'round';
  const from = leg === 'out' ? form.from : form.to;
  const to = leg === 'out' ? form.to : form.from;
  const day = leg === 'out' ? form.departDay : form.returnDay;
  const { first, last } = flightWindow(data.trip, todayIso());
  const { filters, setFilters, visible, status } = results;
  const narrowing = activeFlightFilterCount(filters);
  const capOptions = [...new Set([...results.caps, ...(filters.maxPriceCents != null ? [filters.maxPriceCents] : [])])].sort((a, b) => a - b);

  const select = (fareId: FareId) => {
    if (!open) return;
    dispatch({ type: 'choose', leg, selection: { flight: open, fareId } });
    setOpen(null);
    if (leg === 'out' && round) navigation.push('FlightResults', { tripId, leg: 'back' });
    else navigation.navigate('FlightReview', { tripId });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: 24 }}>
        <TopBar
          title={`${endpointShort(from)} → ${endpointShort(to)}`}
          subtitle={`${leg === 'out' ? (round ? 'Outbound' : 'One way') : 'Return'} · ${weekday(day).slice(0, 3)}, ${formatDay(day)} · ${form.passengers} ${form.passengers === 1 ? 'traveler' : 'travelers'}`}
          right={
            <View>
              <IconButton icon="options-outline" accessibilityLabel={narrowing ? `Filters, ${narrowing} on` : 'Filters and sort'} onPress={() => setFiltersOpen(true)} />
              {narrowing ? (
                <View style={[styles.count, { backgroundColor: colors.primary }]} pointerEvents="none">
                  <Text style={[type.micro, { color: colors.onPrimary }]}>{narrowing}</Text>
                </View>
              ) : null}
            </View>
          }
        />
      </View>

      <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 24, gap: 12 }} showsVerticalScrollIndicator={false}>
        {round ? <Steps leg={leg} /> : null}
        <TourTarget id="flightResults.days">
        <DayStrip
          start={leg === 'out' ? first : form.departDay}
          end={leg === 'out' ? (data.trip.endDate > first ? data.trip.endDate : first) : last}
          value={day}
          onChange={(d) => dispatch({ type: 'edit', patch: leg === 'out' ? { departDay: d } : { returnDay: d } })}
          today={todayIso()}
        />
        </TourTarget>

        <View style={styles.countRow}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[type.h2, { color: colors.text, flex: 1 }]}>
            {status === 'loading' ? 'Finding flights…' : `${visible.length} ${visible.length === 1 ? 'flight' : 'flights'}`}
          </Text>
          {results.sample ? (
            <View accessible accessibilityLabel="Sample flights. These are made up for the demo and cannot be booked." style={[styles.sample, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
              <Ionicons name="flask-outline" size={12} color={colors.subtle} style={{ marginRight: 4 }} />
              <Text style={[type.micro, { color: colors.subtle }]}>Sample flights</Text>
            </View>
          ) : null}
        </View>

        {results.hiddenEarly > 0 ? (
          <Text style={[type.caption, { color: colors.subtle }]}>
            {results.hiddenEarly} {results.hiddenEarly === 1 ? 'flight leaves' : 'flights leave'} before your outbound lands, so {results.hiddenEarly === 1 ? 'it’s' : 'they’re'} hidden.
          </Text>
        ) : null}

        {status === 'loading' ? [0, 1, 2].map((i) => <CardSkeleton key={i} />) : null}
        {status === 'error' ? <ErrorView message="Flights couldn’t load. Check your connection and try again." onRetry={results.retry} /> : null}
        {status === 'ready' && results.total === 0 ? (
          <View style={[styles.none, { borderColor: colors.outline }]}>
            <Text style={[type.h3, { color: colors.text }]}>No flights this day</Text>
            <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>Try another day in the strip above.</Text>
          </View>
        ) : null}
        {status === 'ready' && results.total > 0 && visible.length === 0 ? (
          <View style={[styles.none, { borderColor: colors.outline }]}>
            <Text style={[type.h3, { color: colors.text }]}>No flights match these filters</Text>
            <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>
              {results.total} {results.total === 1 ? 'flight is' : 'flights are'} hidden.
            </Text>
            <PrimaryButton label="Clear filters" variant="secondary" size="md" style={{ marginTop: 12 }} onPress={() => setFilters(DEFAULT_FLIGHT_FILTERS)} />
          </View>
        ) : null}
        {status === 'ready'
          ? visible.map((f, i) => {
              const card = (
                <FlightCard
                  key={f.id}
                  flight={f}
                  badges={results.badges[f.id]}
                  selected={chosen?.flight.id === f.id}
                  fareId={chosen?.flight.id === f.id ? chosen.fareId : undefined}
                  onPress={() => setOpen(f)}
                  saved={isSaved(savedItems, tripId, 'flight', f.id)}
                  onToggleSave={() => {
                    const was = isSaved(savedItems, tripId, 'flight', f.id);
                    toggleSaved({ kind: 'flight', tripId, flight: f, passengers: form.passengers, savedAt: Date.now() });
                    announce(was ? `${f.airline} ${f.flightNumber} removed from Saved.` : `${f.airline} ${f.flightNumber} saved.`);
                  }}
                />
              );
              return i === 0 ? (
                <TourTarget key={f.id} id="flightResults.list">
                  {card}
                </TourTarget>
              ) : (
                card
              );
            })
          : null}
      </TourScrollView>

      <FlightDetailsSheet
        key={open?.id ?? 'none'}
        flight={open}
        passengers={form.passengers}
        initialFare={chosen?.flight.id === open?.id ? chosen?.fareId : 'saver'}
        actionLabel={leg === 'out' && round ? 'Choose · then return' : 'Choose flight'}
        onClose={() => setOpen(null)}
        onSelect={select}
      />

      <Sheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        subtitle={`${visible.length} of ${results.total} flights shown`}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <PrimaryButton label="Clear" variant="secondary" size="md" style={{ flex: 1 }} disabled={narrowing === 0 && filters.sort === 'best'} onPress={() => setFilters(DEFAULT_FLIGHT_FILTERS)} />
            <PrimaryButton label={`Show ${visible.length}`} size="md" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <Text style={[type.overline, { color: colors.subtle, marginBottom: 8 }]}>Stops</Text>
        <View style={styles.wrap}>
          {STOPS.map((s) => (
            <Chip key={s.id} label={s.label} selected={filters.stops === s.id} onPress={() => setFilters({ ...filters, stops: s.id })} />
          ))}
        </View>
        <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 8 }]}>Departure time</Text>
        <View style={styles.wrap}>
          {WINDOW_IDS.map((w: DepartWindow) => (
            <Chip key={w} label={w === 'any' ? 'Any time' : WINDOWS[w].label} selected={filters.window === w} onPress={() => setFilters({ ...filters, window: w })} />
          ))}
        </View>
        {capOptions.length > 0 ? (
          <>
            <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 8 }]}>Price per person</Text>
            <View style={styles.wrap}>
              <Chip label="Any price" selected={filters.maxPriceCents == null} onPress={() => setFilters({ ...filters, maxPriceCents: null })} />
              {capOptions.map((c) => (
                <Chip key={c} label={`Up to ${formatCents(c, { whole: true })}`} selected={filters.maxPriceCents === c} onPress={() => setFilters({ ...filters, maxPriceCents: c })} />
              ))}
            </View>
          </>
        ) : null}
        <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 8 }]}>Sort by</Text>
        <Segmented accessibilityLabel="Sort flights by" value={filters.sort} onChange={(sort) => setFilters({ ...filters, sort })} options={SORTS} />
      </Sheet>
    </View>
  );
}

/** "1 Outbound — 2 Return": where you are in a round trip. */
function Steps({ leg }: { leg: 'out' | 'back' }) {
  const { colors, type } = useTheme();
  const step = (n: number, label: string, on: boolean, done: boolean) => (
    <View style={styles.step}>
      <View style={[styles.stepDot, { backgroundColor: on || done ? colors.primary : colors.surfaceRaised }]}>
        {done ? <Ionicons name="checkmark" size={14} color={colors.onPrimary} /> : <Text style={[type.micro, { color: on ? colors.onPrimary : colors.subtle }]}>{n}</Text>}
      </View>
      <Text style={[type.label, { color: on ? colors.text : colors.subtle, marginLeft: 8 }]}>{label}</Text>
    </View>
  );
  return (
    <View accessible accessibilityLabel={leg === 'out' ? 'Step 1 of 2: choose the outbound flight' : 'Step 2 of 2: choose the return flight'} style={styles.steps}>
      {step(1, 'Outbound', leg === 'out', leg === 'back')}
      <View style={[styles.stepLine, { backgroundColor: colors.border }]} />
      {step(2, 'Return', leg === 'back', false)}
    </View>
  );
}

/** A card-shaped placeholder that breathes while the flights load. */
function CardSkeleton() {
  const { colors } = useTheme();
  const reduce = useCalmMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [pulse, reduce]);
  const breathing = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const bar = (w: `${number}%`, h: number) => <View style={{ height: h, width: w, borderRadius: h / 2, backgroundColor: colors.surfaceSunken }} />;
  return (
    <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.skeleton, { backgroundColor: colors.tile }, breathing]}>
      <View style={styles.skeletonRow}>
        {bar('30%', 18)}
        {bar('30%', 18)}
      </View>
      {bar('100%', 4)}
      <View style={styles.skeletonRow}>
        {bar('45%', 14)}
        {bar('20%', 18)}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  count: { position: 'absolute', right: -2, top: -2, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  steps: { flexDirection: 'row', alignItems: 'center' },
  step: { flexDirection: 'row', alignItems: 'center' },
  stepDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stepLine: { flex: 1, height: 1, marginHorizontal: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  sample: { flexDirection: 'row', alignItems: 'center', minHeight: 24, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1 },
  none: { padding: 16, borderRadius: 24, borderWidth: 1, borderStyle: 'dashed' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skeleton: { borderRadius: 24, padding: 16, gap: 16 },
  skeletonRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
