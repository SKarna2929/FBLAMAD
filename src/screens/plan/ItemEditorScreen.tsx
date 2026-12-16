import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { Chip } from '@/components/Chip';
import { DayStrip } from '@/components/DayStrip';
import { EmptyState } from '@/components/EmptyState';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Stepper } from '@/components/Stepper';
import { TimeField } from '@/components/TimeField';
import { ValidatedInput } from '@/components/ValidatedInput';
import { addDays, formatDuration, todayIso } from '@/logic/dates';
import { hasCoords } from '@/logic/geo';
import { formatCents } from '@/logic/money';
import { suggestSlot } from '@/logic/schedule';
import type { CostModel, ItemKind, Place, TravelMode } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { ItemDraft, saveItem, validateItem } from '@/services/itineraryService';
import { errorMessage } from '@/services/me';
import { Validator } from '@/services/validator';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

const KINDS: { id: ItemKind; label: string; emoji: string }[] = [
  { id: 'activity', label: 'Activity', emoji: '🎟️' },
  { id: 'food', label: 'Food', emoji: '🍽️' },
  { id: 'lodging', label: 'Stay', emoji: '🏨' },
  { id: 'transport', label: 'Travel', emoji: '🚆' },
  { id: 'free', label: 'Free time', emoji: '🌿' },
];

export default function ItemEditorScreen({ navigation, route }: RootScreenProps<'ItemEditor'>) {
  useScreenTips('itemEditor');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const existing = data?.items.find((i) => i.id === route.params.itemId);
  const trip = data?.trip;
  const initialDay = existing?.day ?? route.params.day ?? (trip ? (todayIso() >= trip.startDate && todayIso() <= trip.endDate ? todayIso() : trip.startDate) : null);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [kind, setKind] = useState<ItemKind>(existing?.kind ?? 'activity');
  const [day, setDay] = useState<string | null>(initialDay);
  const [endDay, setEndDay] = useState<string | null>(existing?.endDay ?? (initialDay ? addDays(initialDay, 1) : null));
  const [duration, setDuration] = useState(existing?.durationMin ?? 90);
  const [startTime, setStartTime] = useState<string | null>(
    existing?.startTime ?? (data && initialDay ? suggestSlot(data.items, initialDay, existing?.durationMin ?? 90, { location: existing?.location }) : '10:00'),
  );
  const [location, setLocation] = useState<Place | null>(existing?.location ?? null);
  const [placeText, setPlaceText] = useState(existing?.location?.name ?? '');
  const [travelMode, setTravelMode] = useState<TravelMode>(existing?.travelMode ?? 'walk');
  const [cost, setCost] = useState(Math.round((existing?.estCostCents ?? 0) / 100));
  const [costModel, setCostModel] = useState<CostModel>(existing?.costModel ?? 'perPerson');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [confirmation, setConfirmation] = useState(existing?.details?.confirmationCode ?? '');
  const [address, setAddress] = useState(existing?.details?.address ?? '');
  const [checkOut, setCheckOut] = useState(existing?.details?.checkOutTime ?? '11:00');
  const [showErrors, setShowErrors] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const places = useMemo(() => {
    if (!data) return [];
    const seen = new Map<string, Place>();
    for (const c of data.cards) if (hasCoords(c.location)) seen.set(c.location.name, c.location);
    for (const i of data.items) if (hasCoords(i.location)) seen.set(i.location.name, i.location);
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);

  if (!data || !trip) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ModalHeader title="Itinerary" onClose={() => navigation.goBack()} />
        <EmptyState icon="map-outline" title="Trip not found" message="It may have been deleted." />
      </SafeAreaView>
    );
  }

  const lodging = kind === 'lodging';
  const booking = lodging || kind === 'transport';
  const chosenPlace: Place | null = location && location.name === placeText ? location : placeText.trim() ? { name: placeText.trim() } : null;
  const draft: ItemDraft = {
    id: existing?.id,
    title,
    emoji: existing?.emoji ?? KINDS.find((k) => k.id === kind)!.emoji,
    kind,
    status: existing?.status === 'confirmed' || data.isOrganizer ? 'confirmed' : 'proposed',
    day,
    startTime: lodging ? (startTime ?? '15:00') : startTime,
    endDay: lodging ? endDay : null,
    durationMin: lodging ? 30 : duration,
    location: chosenPlace,
    travelMode,
    estCostCents: cost * 100,
    costModel,
    tags: existing?.tags ?? [],
    cardId: existing?.cardId ?? null,
    decisionId: existing?.decisionId ?? null,
    notes: notes || undefined,
    details: booking ? { ...existing?.details, confirmationCode: confirmation || undefined, address: address || undefined, checkInTime: lodging ? (startTime ?? '15:00') : undefined, checkOutTime: lodging ? checkOut : undefined } : undefined,
    rsvp: existing?.rsvp,
  };
  const liveError = validateItem(trip, draft, data.items);

  const save = () => {
    setSaveError(null);
    if (liveError) {
      setShowErrors(true);
      haptic.warn();
      return;
    }
    try {
      saveItem(trip, draft);
      haptic.success();
      toast(existing ? 'Itinerary updated.' : draft.status === 'proposed' ? 'Proposed — the organizer can confirm it.' : 'Added to the itinerary.', { tone: 'success' });
      navigation.goBack();
    } catch (e) {
      setSaveError(errorMessage(e));
      haptic.warn();
    }
  };

  const suggest = () => {
    if (!day) return;
    const slot = suggestSlot(data.items, day, duration, { id: existing?.id, location: chosenPlace, travelMode, kind });
    if (slot) {
      setStartTime(slot);
      haptic.select();
    } else toast('No free slot that long on this day. Try a shorter duration or another day.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title={existing ? (existing.day ? 'Edit item' : 'Schedule idea') : 'Add to itinerary'} onClose={() => navigation.goBack()} />
        <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <ValidatedInput label="What" value={title} onChangeText={setTitle} validator={(v) => Validator.shortText(v, 'Title')} showErrors={showErrors} placeholder="e.g. Vatican Museums" maxLength={60} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {KINDS.map((k) => (
              <Chip key={k.id} label={k.label} emoji={k.emoji} selected={kind === k.id} onPress={() => setKind(k.id)} size="sm" />
            ))}
          </View>

          <Text style={[type.overline, { color: colors.accentText, marginBottom: 8 }]}>{lodging ? 'Check-in day' : 'Day'}</Text>
          <DayStrip start={lodging ? addDays(trip.startDate, -1) : trip.startDate} end={trip.endDate} value={day} onChange={setDay} today={todayIso()} />
          {lodging ? (
            <>
              <Text style={[type.overline, { color: colors.accentText, marginTop: 16, marginBottom: 8 }]}>Check-out day</Text>
              <DayStrip start={trip.startDate} end={addDays(trip.endDate, 1)} value={endDay} onChange={setEndDay} />
            </>
          ) : null}

          <TourTarget id="itemEditor.time" style={{ marginTop: 16 }}>
            <TimeField label={lodging ? 'Check-in time' : 'Starts at'} value={startTime} onChange={setStartTime} />
            {lodging ? <TimeField label="Check-out time" value={checkOut} onChange={setCheckOut} /> : null}
          </TourTarget>
          {!lodging ? (
            <>
              <Stepper label="Takes" value={duration} min={15} max={720} step={15} format={formatDuration} onChange={setDuration} />
              <PrimaryButton label="Find a free slot" icon="flash-outline" variant="ghost" size="md" onPress={suggest} />
            </>
          ) : null}

          <Text style={[type.overline, { color: colors.accentText, marginTop: 16, marginBottom: 8 }]}>Where</Text>
          <ValidatedInput label="Place" icon="location-outline" value={placeText} onChangeText={(t) => { setPlaceText(t); setLocation(null); }} placeholder="Type a place or pick one below" maxLength={60} />
          {places.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {places.slice(0, 14).map((p) => (
                <Chip key={p.name} label={p.name} size="sm" selected={location?.name === p.name && placeText === p.name} onPress={() => { setLocation(p); setPlaceText(p.name); }} />
              ))}
            </View>
          ) : null}
          {!lodging ? (
            <View style={{ marginBottom: 12 }}>
              <Segmented
                accessibilityLabel="Getting there"
                value={travelMode}
                onChange={setTravelMode}
                options={[
                  { id: 'walk', label: 'Walk', emoji: '🚶' },
                  { id: 'transit', label: 'Transit / taxi', emoji: '🚇' },
                ]}
              />
              <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Picked places have coordinates, so the app can check there’s enough time to get here.</Text>
            </View>
          ) : null}

          <Stepper label="Cost" value={cost} min={0} max={5000} step={cost >= 100 ? 25 : 5} format={(v) => (v === 0 ? 'Free' : formatCents(v * 100, { whole: true }))} onChange={setCost} />
          {cost > 0 ? (
            <Segmented
              accessibilityLabel="Cost is"
              value={costModel}
              onChange={setCostModel}
              options={[
                { id: 'perPerson', label: 'Per person' },
                { id: 'shared', label: 'Split by who goes' },
              ]}
            />
          ) : null}

          {booking ? (
            <>
              <Text style={[type.overline, { color: colors.accentText, marginTop: 16, marginBottom: 8 }]}>Booking details</Text>
              <ValidatedInput label="Confirmation code" icon="barcode-outline" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" maxLength={30} />
              <ValidatedInput label="Address" icon="navigate-outline" value={address} onChangeText={setAddress} maxLength={120} />
            </>
          ) : null}
          <ValidatedInput label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={500} />

          {showErrors && liveError ? <InlineError message={liveError} /> : liveError && day && startTime && title ? <InlineError message={liveError} /> : null}
          {saveError ? <InlineError message={saveError} /> : null}
          {!data.isOrganizer && !existing ? <InlineError tone="info" message="You’re proposing this. It shows as “proposed” until the organizer confirms it." /> : null}
        </TourScrollView>
        <CtaBar>
          <PrimaryButton label={existing ? 'Save changes' : 'Add to itinerary'} icon="checkmark" onPress={save} />
        </CtaBar>
      </SafeAreaView>
    </View>
  );
}
