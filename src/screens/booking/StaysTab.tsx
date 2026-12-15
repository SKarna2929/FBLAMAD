import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import Animated, { FadeOut } from 'react-native-reanimated';

import { SearchSummary } from '@/components/booking/SearchSummary';
import { StayCard } from '@/components/booking/StayCard';
import { StayMap } from '@/components/booking/StayMap';
import { StayPreview } from '@/components/booking/StayPreview';
import { ResultsView, ViewToggle } from '@/components/booking/ViewToggle';
import { Chip } from '@/components/Chip';
import { EmptyState, ErrorView } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Segmented } from '@/components/Segmented';
import { Sheet } from '@/components/Sheet';
import { formatRange } from '@/logic/dates';
import { formatCents } from '@/logic/money';
import { activeFilterCount, DEFAULT_STAY_FILTERS } from '@/logic/staySearch';
import type { StayFilters, StaySort } from '@/models/booking';
import { DURATION, sheetIn } from '@/theme/motion';
import { useToastStore } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useStaySearch } from '@/viewmodels/useStaySearch';
import { useTripData } from '@/viewmodels/useTripData';
import { BookingHeader, useBookingTripId } from './bookingShared';
import { useStayActions } from './StaySheet';

const KINDS: { id: StayFilters['kind']; label: string }[] = [
  { id: 'all', label: 'All stays' },
  { id: 'hotel', label: 'Hotels' },
  { id: 'rental', label: 'Rentals' },
];
const PRICE_CAPS: (number | null)[] = [null, 15000, 20000, 25000];
const RATINGS: (number | null)[] = [null, 4, 4.5];
const SORTS: { id: StaySort; label: string }[] = [
  { id: 'recommended', label: 'Top picks' },
  { id: 'price', label: 'Price' },
  { id: 'rating', label: 'Rating' },
];
/** Room under the list for the floating List / Map switch and the preview card. */
const FLOATING_ROOM = 120;

/**
 * Stays: one view at a time — a calm list of cards, or a full map of price tags — switched by the
 * floating List / Map control. Tapping a card or a price tag slides up a short preview with Save
 * and Add to plan. The compact header shows what is being searched; tapping it opens the filters.
 */
export default function StaysTab() {
  const { colors, type } = useTheme();
  const tripId = useBookingTripId();
  const data = useTripData(tripId);
  const search = useStaySearch(data);
  const actions = useStayActions(data?.trip ?? null);
  const [view, setView] = useState<ResultsView>('list');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { query, region, visible, selected, filters, nights } = search;
  const narrowing = activeFilterCount(filters);
  // While this tab is on screen, toasts sit above the floating List / Map switch.
  const focused = useIsFocused();
  const setLift = useToastStore((s) => s.setLift);
  useEffect(() => {
    setLift(focused ? 72 : 0);
    return () => setLift(0);
  }, [focused, setLift]);

  if (!data || !query || !region) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <BookingHeader title="Stays" />
        <EmptyState icon="location-outline" title="No place on the map yet" message="This trip’s destination has no map location, so there is nowhere to search around. Pick the destination again in trip settings." />
      </View>
    );
  }

  const add = () => {
    if (selected && actions.add(selected, query)) search.select(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BookingHeader title="Stays" />
      <View style={{ paddingHorizontal: 24, paddingBottom: 12 }}>
        <SearchSummary
          icon="search"
          title={query.destination}
          detail={`${formatRange(query.checkIn, query.checkOut)} · ${nights} ${nights === 1 ? 'night' : 'nights'} · ${query.guests} ${query.guests === 1 ? 'guest' : 'guests'}${narrowing ? ` · ${narrowing} ${narrowing === 1 ? 'filter' : 'filters'} on` : ''}`}
          onPress={() => setFiltersOpen(true)}
          hint="Opens filters: type of stay, price, rating and sort order"
        />
        <View style={styles.countRow}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[type.label, { color: colors.text, flex: 1 }]}>
            {search.status === 'loading' ? 'Finding stays…' : `${visible.length} ${visible.length === 1 ? 'stay' : 'stays'}`}
          </Text>
          {search.sample ? (
            <View style={styles.row} accessible accessibilityLabel="Sample listings, made up for the demo">
              <Ionicons name="flask-outline" size={12} color={colors.subtle} style={{ marginRight: 4 }} />
              <Text style={[type.caption, { color: colors.subtle }]}>Sample</Text>
            </View>
          ) : null}
        </View>
      </View>

      {view === 'list' ? (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 4, paddingBottom: FLOATING_ROOM + (selected ? 180 : 0), gap: 24 }}>
          {search.status === 'loading' ? [0, 1].map((i) => <View key={i} accessibilityElementsHidden style={[styles.skeleton, { backgroundColor: colors.surfaceRaised }]} />) : null}
          {search.status === 'error' ? <ErrorView message="Stays couldn’t load. Check your connection and try again." onRetry={search.retry} /> : null}
          {search.status === 'ready' && visible.length === 0 ? (
            <View style={[styles.none, { borderColor: colors.outline }]}>
              <Text style={[type.h3, { color: colors.text }]}>No stays match these filters</Text>
              <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>
                {search.total} {search.total === 1 ? 'stay is' : 'stays are'} hidden. Loosen the price or rating to see more.
              </Text>
              <PrimaryButton label="Clear filters" variant="secondary" size="md" style={{ marginTop: 16 }} onPress={() => search.setFilters(DEFAULT_STAY_FILTERS)} />
            </View>
          ) : null}
          {visible.map((l) => (
            <StayCard
              key={l.id}
              listing={l}
              nights={nights}
              selected={selected?.id === l.id}
              saved={actions.saved(l.id)}
              onToggleSave={() => actions.toggleSave(l, query, nights)}
              onPress={() => search.select(selected?.id === l.id ? null : l.id)}
            />
          ))}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <StayMap listings={visible} selectedId={selected?.id ?? null} onSelect={(id) => search.select(id)} onMapPress={() => search.select(null)} region={region} style={StyleSheet.absoluteFill} />
        </View>
      )}

      {/* Floating: the preview of the chosen stay, then the List / Map switch under it. */}
      <View pointerEvents="box-none" style={styles.floating}>
        {selected ? (
          <Animated.View key={selected.id} entering={sheetIn(160, 280)} exiting={FadeOut.duration(DURATION.fast)} style={{ marginBottom: 12 }}>
            <StayPreview
              listing={selected}
              nights={nights}
              saved={actions.saved(selected.id)}
              onToggleSave={() => actions.toggleSave(selected, query, nights)}
              onAdd={add}
              onClose={() => search.select(null)}
            />
          </Animated.View>
        ) : null}
        <ViewToggle value={view} onChange={setView} />
      </View>

      <Sheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        subtitle={`${visible.length} of ${search.total} stays shown`}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <PrimaryButton label="Clear" variant="secondary" size="md" style={{ flex: 1 }} disabled={narrowing === 0 && filters.sort === 'recommended'} onPress={() => search.setFilters(DEFAULT_STAY_FILTERS)} />
            <PrimaryButton label={`Show ${visible.length}`} size="md" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <Text style={[type.overline, { color: colors.subtle, marginBottom: 12 }]}>Type of stay</Text>
        <View style={styles.wrap}>
          {KINDS.map((k) => (
            <Chip key={k.id} role="radio" label={k.label} selected={filters.kind === k.id} onPress={() => search.setFilters({ ...filters, kind: k.id })} />
          ))}
        </View>
        <Text style={[type.overline, { color: colors.subtle, marginTop: 32, marginBottom: 12 }]}>Price per night</Text>
        <View style={styles.wrap}>
          {PRICE_CAPS.map((cap) => (
            <Chip key={String(cap)} role="radio" label={cap == null ? 'Any price' : `Up to ${formatCents(cap, { whole: true })}`} selected={filters.maxNightlyCents === cap} onPress={() => search.setFilters({ ...filters, maxNightlyCents: cap })} />
          ))}
        </View>
        <Text style={[type.overline, { color: colors.subtle, marginTop: 32, marginBottom: 12 }]}>Guest rating</Text>
        <View style={styles.wrap}>
          {RATINGS.map((r) => (
            <Chip key={String(r)} role="radio" label={r == null ? 'Any rating' : `${r.toFixed(1)} and up`} selected={filters.minRating === r} onPress={() => search.setFilters({ ...filters, minRating: r })} />
          ))}
        </View>
        <Text style={[type.overline, { color: colors.subtle, marginTop: 32, marginBottom: 12 }]}>Sort by</Text>
        <Segmented accessibilityLabel="Sort stays by" value={filters.sort} onChange={(sort) => search.setFilters({ ...filters, sort })} options={SORTS} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  countRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  floating: { position: 'absolute', left: 16, right: 16, bottom: 16 },
  skeleton: { height: 280, borderRadius: 20 },
  none: { padding: 20, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
