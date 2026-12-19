import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { AmbientBackground } from '@/components/AmbientBackground';
import { CalendarRange } from '@/components/CalendarRange';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar } from '@/components/Screen';
import { StepProgress } from '@/components/StepProgress';
import { ValidatedInput } from '@/components/ValidatedInput';
import { destinationFor } from '@/data/catalog';
import { useDataStore } from '@/data/session';
import { addDays, diffDays, formatRange, todayIso, weekday } from '@/logic/dates';
import { Attraction, bundledKeyFor, KIND_ICON, KIND_LABEL, PlaceSuggestion } from '@/logic/places';
import type { CoverKey } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { publishNeedsToTrip } from '@/services/needsService';
import { nearbyAttractions, popularPlaces, searchPlaces } from '@/services/placeService';
import { createTrip } from '@/services/tripService';
import { Validator } from '@/services/validator';
import { useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/toastStore';
import { COVER_LABELS, covers, fallbackCover } from '@/theme/images';
import { DURATION, EASE, riseIn, slideIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

const STEPS = ['Where', 'When', 'Style', 'Go'];
const COVER_KEYS = Object.keys(covers) as CoverKey[];

/**
 * New trip, as a four-slide flow:
 *   1 Where?  live search of every place on Earth, with photos (offline: popular places)
 *   2 When?   calendar range + quick picks
 *   3 Style   name + cover photo, with a live preview
 *   4 Go      summary → builds a swipe deck from real sights near the destination
 */
export default function CreateTripScreen({ navigation }: RootScreenProps<'CreateTrip'>) {
  useScreenTips('createTrip');
  const { colors, type } = useTheme();
  const today = todayIso();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [place, setPlace] = useState<PlaceSuggestion | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [cover, setCover] = useState<'place' | CoverKey>('place');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const setCurrent = useSettingsStore((s) => s.setCurrentTrip);

  const go = useCallback(
    (to: number) => {
      setDir(to > step ? 1 : -1);
      setError(null);
      setStep(to);
    },
    [step],
  );

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (step > 0 && !busy) {
          go(step - 1);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [step, go, busy]),
  );

  const pick = (p: PlaceSuggestion) => {
    setPlace(p);
    setName(`${p.name.split(',')[0]} with the crew`);
    setCover(p.imageUrl ? 'place' : (destinationFor(bundledKeyFor(p.name, p.country))?.cover ?? fallbackCover(p.name)));
    haptic.select();
    setTimeout(() => go(1), 160);
  };

  const create = async () => {
    if (!place || !start || !end) return;
    const err = Validator.tripName(name) ?? Validator.tripDates(start, end, today);
    if (err) {
      setError(err);
      haptic.warn();
      return;
    }
    const key = bundledKeyFor(place.name, place.country);
    const destination = place.country && place.country !== place.name ? `${place.name}, ${place.country}` : place.name;
    try {
      let attractions: Attraction[] = [];
      if (key === 'other' && useDataStore.getState().online) {
        setBusy(`Finding the best spots in ${place.name}…`);
        attractions = await nearbyAttractions({ lat: place.lat, lng: place.lng }, place.name, place.kind === 'country' || place.kind === 'region' ? 40 : 20);
      }
      setBusy('Packing your bags…');
      const trip = createTrip({
        name,
        destination,
        destinationKey: key,
        coverKey: cover === 'place' ? (destinationFor(key)?.cover ?? fallbackCover(place.name)) : cover,
        coverUrl: cover === 'place' ? place.imageUrl : null,
        place: { name: place.name, subtitle: place.subtitle, country: place.country, lat: place.lat, lng: place.lng, imageUrl: place.imageUrl },
        startDate: start,
        endDate: end,
        attractions,
      });
      void publishNeedsToTrip(trip.id);
      setCurrent(trip.id);
      haptic.success();
      toast(`${trip.name} is ready. Share code ${trip.inviteCode} with your crew!`, { tone: 'success' });
      navigation.replace('TripOverview', { tripId: trip.id });
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    } finally {
      setBusy(null);
    }
  };

  const entering = slideIn(dir > 0 ? 1 : -1);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="top" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={styles.topBar}>
          <IconButton
            icon={step === 0 ? 'close' : 'arrow-back'}
            accessibilityLabel={step === 0 ? 'Close' : 'Previous step'}
            onPress={() => (step === 0 ? navigation.goBack() : go(step - 1))}
            size={44}
            disabled={!!busy}
          />
          <View style={{ flex: 1, marginHorizontal: 16 }}>
            <StepProgress step={step} total={4} labels={STEPS} />
          </View>
          <Text style={[type.label, { color: colors.subtle, minWidth: 34, textAlign: 'right' }]}>{step + 1}/4</Text>
        </View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <Animated.View key={step} entering={entering} style={{ flex: 1 }}>
            {step === 0 ? <WhereStep selected={place} onPick={pick} /> : null}
            {step === 1 && place ? (
              <WhenStep
                place={place}
                start={start}
                end={end}
                onChange={(s, e) => {
                  setStart(s);
                  setEnd(e);
                }}
                onNext={() => go(2)}
              />
            ) : null}
            {step === 2 && place && start && end ? (
              <StyleStep
                place={place}
                name={name}
                onName={setName}
                cover={cover}
                onCover={setCover}
                start={start}
                end={end}
                error={error}
                onNext={() => {
                  const e = Validator.tripName(name);
                  if (e) setError(e);
                  else go(3);
                }}
              />
            ) : null}
            {step === 3 && place && start && end ? <ReadyStep place={place} name={name} start={start} end={end} cover={cover} busy={busy} error={error} onCreate={create} /> : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/* ───────────────────────────── 1 · Where ───────────────────────────── */

function WhereStep({ selected, onPick }: { selected: PlaceSuggestion | null; onPick: (p: PlaceSuggestion) => void }) {
  const { colors, type, radii } = useTheme();
  const [query, setQuery] = useState(selected?.name ?? '');
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [popular, setPopular] = useState<PlaceSuggestion[]>([]);
  /** The query the current results belong to — while it differs from the box, we're still searching. */
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    const c = new AbortController();
    popularPlaces(c.signal).then(setPopular).catch(() => undefined);
    return () => c.abort();
  }, []);

  useEffect(() => {
    const q = query.trim();
    ctrl.current?.abort();
    if (q.length < 2) return;
    const c = new AbortController();
    ctrl.current = c;
    const t = setTimeout(() => {
      searchPlaces(q, c.signal, (early) => {
        // Show the names straight away; photos fill in a moment later.
        setResults(early);
        setResultsFor(q);
      })
        .then((r) => {
          if (c.signal.aborted) return;
          setResults(r.places);
          setOffline(r.offline);
          setResultsFor(q);
        })
        .catch(() => undefined);
    }, 260);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [query]);

  const showPopular = query.trim().length < 2;
  const searching = !showPopular && resultsFor !== query.trim();

  return (
    <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={[type.hero, { color: colors.text, marginTop: 8 }]}>
        Where to?
      </Text>
      <Text style={[type.body, { color: colors.subtle, marginTop: 8, marginBottom: 16 }]}>Search any city, island, country or national park.</Text>

      <TourTarget id="createTrip.destination">
      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.accent, borderRadius: radii.pill }]}>
        <Ionicons name="search" size={20} color={colors.accentText} style={{ marginRight: 12 }} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Try “Lisbon”, “Bali” or “Yosemite”"
          placeholderTextColor={colors.subtle}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search destinations"
          style={[type.body, { flex: 1, color: colors.text, paddingVertical: 16, outlineStyle: 'none' } as object]}
        />
        {searching ? <ActivityIndicator color={colors.accent} /> : null}
        {query ? <IconButton icon="close-circle" accessibilityLabel="Clear search" onPress={() => setQuery('')} size={34} /> : null}
      </View>
      </TourTarget>

      {offline && !showPopular ? (
        <View style={{ marginTop: 12 }}>
          <InlineError tone="info" message="You’re offline — showing popular places. Every place on Earth is searchable when you’re back online." />
        </View>
      ) : null}

      {showPopular ? (
        <>
          <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 12 }]}>Popular right now</Text>
          <View style={styles.grid}>
            {popular.map((p, i) => (
              <Animated.View key={p.id} entering={riseIn(30 * i)} style={{ width: '48%' }}>
                {i === 0 ? (
                  <TourTarget id="createTrip.popular">
                    <PlaceTile place={p} onPress={() => onPick(p)} />
                  </TourTarget>
                ) : (
                  <PlaceTile place={p} onPress={() => onPick(p)} />
                )}
              </Animated.View>
            ))}
          </View>
        </>
      ) : (
        <View style={{ marginTop: 16 }} accessibilityRole="list">
          {results.length === 0 && searching ? (
            <Text accessibilityLiveRegion="polite" style={[type.body, { color: colors.subtle, marginTop: 12 }]}>Searching for “{query.trim()}”…</Text>
          ) : null}
          {results.length === 0 && !searching ? (
            <Text style={[type.body, { color: colors.subtle, marginTop: 12 }]}>No places found for “{query.trim()}”. Check the spelling, or try a nearby city.</Text>
          ) : null}
          {results.map((p, i) => (
            <Animated.View key={p.id} entering={riseIn(25 * i, 6, DURATION.base)}>
              <PlaceRow place={p} onPress={() => onPick(p)} />
            </Animated.View>
          ))}
        </View>
      )}

      <Text style={[type.caption, { color: colors.subtle, marginTop: 20, textAlign: 'center' }]}>
        Places © OpenStreetMap contributors (Photon) · Photos: Wikipedia / Wikimedia Commons
      </Text>
    </TourScrollView>
  );
}

function placeSource(place: PlaceSuggestion): { uri: string } | number | null {
  // Our own curated photos win for the places we ship one for (Wikipedia's lead image for a
  // country is often its flag); everywhere else uses the Wikipedia photo.
  const bundled = destinationFor(bundledKeyFor(place.name, place.country));
  if (bundled) return covers[bundled.cover];
  return place.imageUrl ? { uri: place.imageUrl } : null;
}

function PlaceThumb({ place, size }: { place: PlaceSuggestion; size: number }) {

  const source = placeSource(place);
  if (source) return <View aria-hidden><Image source={source} style={{ width: size, height: size, borderRadius: size * 0.28 }} contentFit="cover" transition={200} accessible={false} alt="" /></View>;
  return (
    <LinearGradient
      colors={['#3A3C42', '#111214']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size * 0.28, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontSize: size * 0.45 }}>{KIND_ICON[place.kind]}</Text>
    </LinearGradient>
  );
}

function PlaceRow({ place, onPress }: { place: PlaceSuggestion; onPress: () => void }) {
  const { colors, type } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${place.subtitle}. ${KIND_LABEL[place.kind]}.`}
      style={[styles.row, { borderColor: colors.border }]}
    >
      <PlaceThumb place={place} size={56} />
      <View style={{ flex: 1, marginLeft: 16 }}>
        <Text style={[type.h3, { color: colors.text }]} numberOfLines={1}>
          {place.name}
        </Text>
        <Text style={[type.bodySm, { color: colors.subtle }]} numberOfLines={1}>
          {place.subtitle}
        </Text>
      </View>
      <View style={[styles.kind, { backgroundColor: colors.accentSoft }]}>
        <Text style={[type.caption, { color: colors.accentText }]}>{KIND_LABEL[place.kind]}</Text>
      </View>
    </PressableScale>
  );
}

function PlaceTile({ place, onPress }: { place: PlaceSuggestion; onPress: () => void }) {
  const { type, radii } = useTheme();
  const source = placeSource(place);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.96}
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${place.subtitle}`}
      style={{ height: 150, borderRadius: radii.xl, overflow: 'hidden', marginBottom: 12, backgroundColor: '#26282D' }}
    >
      {source ? (
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} accessible={false} alt="" />
      ) : (
        <LinearGradient colors={['#3A3C42', '#111214']} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ fontSize: 40 }}>{KIND_ICON[place.kind]}</Text>
        </LinearGradient>
      )}
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', left: 12, right: 12, bottom: 10 }}>
        <Text style={[type.h3, { color: '#fff' }]} numberOfLines={1}>
          {place.name}
        </Text>
        <Text style={[type.caption, { color: 'rgba(255,255,255,0.85)' }]} numberOfLines={1}>
          {place.country}
        </Text>
      </View>
    </PressableScale>
  );
}

/* ───────────────────────────── 2 · When ───────────────────────────── */

function WhenStep({
  place,
  start,
  end,
  onChange,
  onNext,
}: {
  place: PlaceSuggestion;
  start: string | null;
  end: string | null;
  onChange: (s: string | null, e: string | null) => void;
  onNext: () => void;
}) {
  const { colors, type } = useTheme();
  const today = todayIso();
  const quick = useMemo(() => {
    const dow = new Date(`${today}T12:00:00`).getDay();
    const sat = dow === 6 ? today : addDays(today, (6 - dow + 7) % 7);
    return [
      { label: 'This weekend', s: sat, e: addDays(sat, 1) },
      { label: 'Next weekend', s: addDays(sat, 7), e: addDays(sat, 8) },
      { label: 'In 2 weeks · 5 days', s: addDays(today, 14), e: addDays(today, 18) },
      { label: 'Next month · 1 week', s: addDays(today, 30), e: addDays(today, 36) },
    ];
  }, [today]);
  const err = start && end ? Validator.tripDates(start, end, today) : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        <PlaceBadge place={place} />
        <Text accessibilityRole="header" style={[type.hero, { color: colors.text, marginTop: 16 }]}>
          When are you going?
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16, marginBottom: 16 }}>
          {quick.map((q) => (
            <Chip key={q.label} label={q.label} size="sm" selected={start === q.s && end === q.e} onPress={() => onChange(q.s, q.e)} />
          ))}
        </View>
        <Card>
          <CalendarRange start={start} end={end} minDay={today} onChange={onChange} />
        </Card>
        {err ? (
          <View style={{ marginTop: 12 }}>
            <InlineError message={err} />
          </View>
        ) : null}
      </ScrollView>
      <CtaBar>
        <PrimaryButton
          label={start && end ? `${formatRange(start, end)} · ${diffDays(start, end) + 1} days` : 'Pick your dates'}
          trailingIcon="arrow-forward"
          disabled={!start || !end || !!err}
          onPress={onNext}
        />
      </CtaBar>
    </View>
  );
}

function PlaceBadge({ place }: { place: PlaceSuggestion }) {
  const { colors, type } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <PlaceThumb place={place} size={32} />
      <Text style={[type.label, { color: colors.text, marginLeft: 12 }]}>
        {place.name}
        <Text style={{ color: colors.subtle }}> · {place.country ?? KIND_LABEL[place.kind]}</Text>
      </Text>
    </View>
  );
}

/* ───────────────────────────── 3 · Style ───────────────────────────── */

function StyleStep({
  place,
  name,
  onName,
  cover,
  onCover,
  start,
  end,
  onNext,
  error,
}: {
  place: PlaceSuggestion;
  name: string;
  onName: (s: string) => void;
  cover: 'place' | CoverKey;
  onCover: (c: 'place' | CoverKey) => void;
  start: string;
  end: string;
  onNext: () => void;
  error: string | null;
}) {
  const { colors, type, radii } = useTheme();
  const short = place.name.split(',')[0];
  const ideas = [`${short} with the crew`, `${short} getaway`, `${short} ${weekday(start)}–${weekday(end)}`, `Road to ${short}`];
  const options: ('place' | CoverKey)[] = [...(place.imageUrl ? (['place'] as const) : []), ...COVER_KEYS];
  const src = (c: 'place' | CoverKey) => (c === 'place' && place.imageUrl ? { uri: place.imageUrl } : covers[c === 'place' ? fallbackCover(place.name) : c]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={[type.hero, { color: colors.text, marginTop: 8 }]}>
          Make it yours
        </Text>
        <View style={{ height: 210, borderRadius: radii.xxl, overflow: 'hidden', marginTop: 16, marginBottom: 16 }}>
          <Image source={src(cover)} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} accessibilityLabel={cover === 'place' ? `Photo of ${place.name}` : COVER_LABELS[cover]} />
          <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.82)']} style={StyleSheet.absoluteFill} />
          <View style={{ position: 'absolute', left: 18, right: 18, bottom: 16 }}>
            <Text style={[type.overline, { color: 'rgba(255,255,255,0.86)' }]}>{place.name}</Text>
            <Text style={[type.h1, { color: '#fff', marginTop: 4 }]} numberOfLines={2}>
              {name || 'Your trip'}
            </Text>
            <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.85)', marginTop: 4 }]}>{formatRange(start, end)}</Text>
          </View>
        </View>
        <ValidatedInput label="Trip name" value={name} onChangeText={onName} validator={Validator.tripName} maxLength={40} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {ideas.map((i) => (
            <Chip key={i} label={i} size="sm" selected={name === i} onPress={() => onName(i)} />
          ))}
        </View>
        <Text style={[type.overline, { color: colors.subtle, marginBottom: 12 }]}>Cover photo</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24 }} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
          {options.map((c) => {
            const on = c === cover;
            return (
              <PressableScale
                key={c}
                onPress={() => onCover(c)}
                feedback="select"
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={c === 'place' ? `Photo of ${place.name}` : COVER_LABELS[c]}
                style={{ width: 92, height: 116, borderRadius: 20, overflow: 'hidden', borderWidth: 3, borderColor: on ? colors.accent : 'transparent' }}
              >
                <Image source={src(c)} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
                {c === 'place' ? (
                  <View style={styles.coverTag}>
                    <Text style={[type.micro, { color: '#fff' }]}>{short}</Text>
                  </View>
                ) : null}
              </PressableScale>
            );
          })}
        </ScrollView>
        {error ? (
          <View style={{ marginTop: 12 }}>
            <InlineError message={error} />
          </View>
        ) : null}
      </ScrollView>
      <CtaBar>
        <PrimaryButton label="Looks good" trailingIcon="arrow-forward" onPress={onNext} />
      </CtaBar>
    </View>
  );
}

/* ───────────────────────────── 4 · Go ───────────────────────────── */

function ReadyStep({
  place,
  name,
  start,
  end,
  cover,
  busy,
  error,
  onCreate,
}: {
  place: PlaceSuggestion;
  name: string;
  start: string;
  end: string;
  cover: 'place' | CoverKey;
  busy: string | null;
  error: string | null;
  onCreate: () => void;
}) {
  const { colors, type, radii } = useTheme();
  const online = useDataStore((s) => s.online);
  const key = bundledKeyFor(place.name, place.country);
  const short = place.name.split(',')[0];
  const deckLine =
    key !== 'other'
      ? `A hand-picked swipe deck for ${destinationFor(key)?.name}`
      : online
        ? `Real, famous places in ${short} to swipe on — with photos`
        : 'A starter deck (real places load when you’re online)';
  const rows: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }[] = [
    { icon: 'location', title: place.name, body: place.subtitle },
    { icon: 'calendar', title: formatRange(start, end), body: `${diffDays(start, end) + 1} days · starts on a ${weekday(start)}` },
    { icon: 'albums', title: 'Swipe to Shape', body: deckLine },
    { icon: 'sparkles', title: 'Trip Copilot', body: 'Ask for a day-by-day plan any time in the Plan tab' },
    { icon: 'key', title: 'Invite code', body: 'Share it so your crew can join in one tap' },
    { icon: 'checkbox', title: 'Packing list', body: 'A starter list tailored to the trip' },
  ];
  const source = cover === 'place' && place.imageUrl ? { uri: place.imageUrl } : covers[cover === 'place' ? fallbackCover(place.name) : cover];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        <Text accessibilityRole="header" style={[type.hero, { color: colors.text, marginTop: 8 }]}>
          Ready to go?
        </Text>
        <Text style={[type.body, { color: colors.subtle, marginTop: 8, marginBottom: 16 }]}>
          Here’s what we’ll set up for <Text style={{ color: colors.text }}>{name}</Text>.
        </Text>
        <View style={{ height: 120, borderRadius: radii.xl, overflow: 'hidden', marginBottom: 16 }}>
          <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
          <LinearGradient colors={['rgba(11,15,23,0.05)', 'rgba(11,15,23,0.65)']} style={StyleSheet.absoluteFill} />
        </View>
        <Card padded={false}>
          {rows.map((r, i) => (
            <View key={r.title} style={[styles.summaryRow, { borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: colors.border }]}>
              <View style={[styles.summaryIcon, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name={r.icon} size={18} color={colors.accentText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[type.h3, { color: colors.text }]}>{r.title}</Text>
                <Text style={[type.bodySm, { color: colors.subtle }]}>{r.body}</Text>
              </View>
            </View>
          ))}
        </Card>
        {error ? (
          <View style={{ marginTop: 12 }}>
            <InlineError message={error} />
          </View>
        ) : null}
      </ScrollView>
      <CtaBar>
        {busy ? (
          <Animated.Text entering={FadeIn.duration(DURATION.base).easing(EASE)} accessibilityLiveRegion="polite" style={[type.label, { color: colors.subtle, textAlign: 'center', marginBottom: 12 }]}>
            {busy}
          </Animated.Text>
        ) : null}
        <PrimaryButton label="Create trip" icon="sparkles" variant="accent" busy={!!busy} onPress={onCreate} />
      </CtaBar>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderWidth: 1.5, minHeight: 56 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  kind: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, marginLeft: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', padding: 8, paddingRight: 16, borderRadius: 999, borderWidth: 1, marginTop: 8 },
  coverTag: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  summaryIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
});
