import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Accent } from '@/components/Accent';
import { Avatar } from '@/components/Avatar';
import { IconButton } from '@/components/IconButton';
import { Divider, ListRow } from '@/components/ListRow';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PressableScale } from '@/components/PressableScale';
import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { TripCard } from '@/components/TripCard';
import { useDataStore } from '@/data/session';
import { DEFAULT_AVATAR } from '@/logic/avatar';
import { matchesFilter, TRIP_FILTERS, TripFilter } from '@/logic/lifecycle';
import type { RootStackParamList } from '@/navigation/types';
import { loadSampleTrips } from '@/services/demoService';
import { useAuthStore } from '@/stores/authStore';
import { useProfileStore } from '@/stores/profileStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/toastStore';
import { covers } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import { useMyTrips } from '@/viewmodels/useTrips';

const EMPTY_COPY: Record<TripFilter, string> = {
  all: 'No trips yet',
  upcoming: 'Nothing coming up',
  ongoing: 'No trip in progress',
  past: 'No past trips yet',
};

const FILTER_ICONS: Record<TripFilter, keyof typeof Ionicons.glyphMap> = {
  all: 'apps',
  upcoming: 'time-outline',
  ongoing: 'walk-outline',
  past: 'checkmark-done-outline',
};

/**
 * Home, on a white canvas: round buttons across the top, a big two-line title, a search field
 * with a round button beside it, filter chips (the chosen one a black pill, the rest round icon
 * buttons), then every trip as a card with its photo, name, dates and a black "View trip" pill.
 */
export default function TripsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, type, spacing, highContrast } = useTheme();
  const profile = useProfileStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  // The intro (after sign-up) goes first; only one set runs at a time, so 'trips' waits for it.
  useScreenTips('intro');
  useScreenTips('trips');
  const ready = useDataStore((s) => s.ready);
  const setCurrent = useSettingsStore((s) => s.setCurrentTrip);
  const trips = useMyTrips();
  const [filter, setFilter] = useState<TripFilter>('all');
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState(false);
  const first = (profile?.displayName ?? user?.displayName ?? 'Traveler').split(/\s+/)[0];
  const q = query.trim().toLowerCase();
  const shown = trips.filter((t) => matchesFilter(t.stage, filter) && (!q || `${t.trip.name} ${t.trip.destination}`.toLowerCase().includes(q)));
  const count = (f: TripFilter) => trips.filter((t) => matchesFilter(t.stage, f)).length;

  const open = (tripId: string) => {
    setCurrent(tripId);
    navigation.navigate('TripOverview', { tripId });
  };

  const loadSamples = () => {
    loadSampleTrips();
    toast('Four sample trips loaded — one for each stage.', { tone: 'success' });
  };

  const go = (to: () => void) => {
    setMenu(false);
    to();
  };

  return (
    <Screen tabInset>
      <View style={styles.top}>
        <TourTarget id="trips.samples">
          <IconButton icon="menu" accessibilityLabel="Menu" onPress={() => setMenu(true)} />
        </TourTarget>
        <View style={{ flex: 1 }} />
        <TourTarget id="trips.newTrip">
          <IconButton icon="add" accessibilityLabel="New trip" onPress={() => navigation.navigate('CreateTrip')} />
        </TourTarget>
        <PressableScale onPress={() => navigation.navigate('Tabs', { screen: 'Profile' })} accessibilityRole="button" accessibilityLabel="Open your profile" scaleTo={0.92} style={{ marginLeft: 8 }}>
          <Avatar config={profile?.avatar ?? DEFAULT_AVATAR} size={48} framing="head" ring={colors.border} accessibilityLabel="" />
        </PressableScale>
      </View>

      <Text accessibilityRole="header" style={[type.display, { color: colors.text, marginTop: 20 }]}>
        Where to{'\n'}
        <Accent>next, {first}?</Accent>
      </Text>

      <View style={styles.searchRow}>
        <View style={[styles.search, { backgroundColor: colors.surfaceRaised, borderColor: highContrast ? colors.outline : 'transparent' }]}>
          <Ionicons name="search-outline" size={20} color={colors.text} style={{ marginLeft: 16, marginRight: 8 }} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your trips"
            placeholderTextColor={colors.subtle}
            accessibilityLabel="Search your trips"
            returnKeyType="search"
            style={[type.body, styles.searchInput, { color: colors.text }]}
          />
          {query ? <IconButton icon="close" size={32} accessibilityLabel="Clear search" onPress={() => setQuery('')} style={{ marginRight: 8 }} /> : null}
        </View>
        <TourTarget id="trips.join">
          <IconButton icon="key-outline" accessibilityLabel="Join a friend’s trip with an invite code" onPress={() => navigation.navigate('JoinTrip')} />
        </TourTarget>
      </View>
      <OfflineBanner />

      {trips.length > 0 ? (
        <>
          <TourTarget id="trips.filters">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.screen, marginTop: 16 }} contentContainerStyle={{ paddingHorizontal: spacing.screen, gap: 8 }}>
              {TRIP_FILTERS.map((f) => (
                <FilterPill key={f.id} label={f.label} icon={FILTER_ICONS[f.id]} selected={filter === f.id} onPress={() => setFilter(f.id)} hint={`${count(f.id)} trips. Filters your trips by stage.`} />
              ))}
            </ScrollView>
          </TourTarget>

          {shown.length > 0 ? (
            <View style={{ gap: 16, marginTop: 16 }}>
              {shown.map((t, i) =>
                i === 0 ? (
                  <TourTarget key={t.trip.id} id="trips.card">
                    <TripCard summary={t} onPress={() => open(t.trip.id)} />
                  </TourTarget>
                ) : (
                  <TripCard key={t.trip.id} summary={t} onPress={() => open(t.trip.id)} />
                ),
              )}
            </View>
          ) : ready ? (
            <View style={[styles.emptyFilter, { borderColor: colors.outline }]}>
              <Text style={[type.h3, { color: colors.text }]}>{q ? `No trips match “${query.trim()}”` : EMPTY_COPY[filter]}</Text>
              <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>{q ? 'Try a trip name or a city.' : 'Trips move between chips on their own as the dates arrive.'}</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {ready && trips.length === 0 ? (
        <View style={{ marginTop: 24 }}>
          <PhotoFan />
          <Text style={[type.h1, { color: colors.text, textAlign: 'center', marginTop: 24 }]}>Plan your next escape together</Text>
          <Text style={[type.body, { color: colors.subtle, marginTop: 8, textAlign: 'center' }]}>Create a trip and share its code, join a friend’s trip, or look around with sample trips first.</Text>
          <View style={{ gap: 12, marginTop: 24 }}>
            <TourTarget id="trips.newTrip">
              <PrimaryButton label="Create a trip" trailingIcon="arrow-forward" onPress={() => navigation.navigate('CreateTrip')} />
            </TourTarget>
            <TourTarget id="trips.join">
              <PrimaryButton label="Join with a code" icon="key-outline" variant="secondary" onPress={() => navigation.navigate('JoinTrip')} />
            </TourTarget>
            <TourTarget id="trips.samples">
              <PrimaryButton label="Explore 4 sample trips" variant="ghost" onPress={loadSamples} accessibilityHint="Adds one sample trip for each stage: dream, plan, go and remember" />
            </TourTarget>
          </View>
        </View>
      ) : null}

      <Sheet visible={menu} onClose={() => setMenu(false)} title="Menu">
        <ListRow icon="add" label="New trip" sublabel="Pick a place and dates, then invite the crew" onPress={() => go(() => navigation.navigate('CreateTrip'))} />
        <Divider />
        <ListRow icon="key-outline" label="Join with a code" sublabel="Got a 6-character invite code?" onPress={() => go(() => navigation.navigate('JoinTrip'))} />
        <Divider />
        <ListRow icon="albums-outline" label="Sample trips" sublabel="Load or reset one trip for each stage" onPress={() => go(loadSamples)} />
        <Divider />
        <ListRow icon="person-circle-outline" label="Profile and settings" onPress={() => go(() => navigation.navigate('Tabs', { screen: 'Profile' }))} />
        <Divider />
        <ListRow icon="help-circle-outline" label="Help" onPress={() => go(() => navigation.navigate('Help'))} />
      </Sheet>
    </Screen>
  );
}

/**
 * Stage filter: an icon and its name. The chosen one is a black pill with its icon in a white
 * circle. Names are always shown — an icon alone is a guessing game.
 */
function FilterPill({ label, icon, selected, onPress, hint }: { label: string; icon: keyof typeof Ionicons.glyphMap; selected: boolean; onPress: () => void; hint: string }) {
  const { colors, type, highContrast, touch } = useTheme();
  const h = Math.max(44, touch - 4);
  return (
    <PressableScale
      onPress={onPress}
      feedback="select"
      scaleTo={0.96}
      hitSlop={{ top: (touch - h) / 2, bottom: (touch - h) / 2 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected }}
      style={[styles.filter, { minHeight: h, backgroundColor: selected ? colors.primary : 'transparent', borderColor: selected ? colors.primary : highContrast ? colors.outline : colors.border }]}
    >
      <Ionicons name={icon} size={16} color={selected ? colors.onPrimary : colors.text} />
      <Text style={[type.label, { color: selected ? colors.onPrimary : colors.text, marginLeft: 8 }]}>{label}</Text>
    </PressableScale>
  );
}

/** Three of the app's own cover photos, fanned out — the empty home's invitation to start. */
function PhotoFan() {
  const { shadows } = useTheme();
  return (
    <View style={styles.fan} aria-hidden>
      <Image source={covers.amalfi} style={[styles.fanSide, { transform: [{ rotate: '-9deg' }], boxShadow: shadows.soft }]} contentFit="cover" alt="" />
      <Image source={covers.maldives} style={[styles.fanSide, { transform: [{ rotate: '9deg' }], boxShadow: shadows.soft }]} contentFit="cover" alt="" />
      <Image source={covers.kyoto} style={[styles.fanCenter, { boxShadow: shadows.card }]} contentFit="cover" alt="" />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 24, borderWidth: 1.5 },
  searchInput: { flex: 1, minHeight: 48, paddingVertical: 8, outlineStyle: 'none' } as object,
  filter: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: 1, paddingHorizontal: 18 },
  emptyFilter: { padding: 16, borderRadius: 28, borderWidth: 1, borderStyle: 'dashed', marginTop: 16 },
  fan: { height: 184, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 64 },
  fanSide: { width: 104, height: 144, borderRadius: 24 },
  fanCenter: { position: 'absolute', width: 124, height: 176, borderRadius: 28 },
});
