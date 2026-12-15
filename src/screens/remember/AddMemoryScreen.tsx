import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { ValidatedInput } from '@/components/ValidatedInput';
import { isoFromEpoch, todayIso } from '@/logic/dates';
import type { Place, StoryItem } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { addMemory, PickedPhoto, pickPhoto } from '@/services/storyService';
import { Validator } from '@/services/validator';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

export default function AddMemoryScreen({ navigation, route }: RootScreenProps<'AddMemory'>) {
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const [kind, setKind] = useState<StoryItem['kind']>(route.params.kind);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [caption, setCaption] = useState('');
  const [place, setPlace] = useState('');
  const [placeObj, setPlaceObj] = useState<Place | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Suggest places from today's plan first, then the rest of the itinerary.
  const places = useMemo(() => {
    if (!data) return [];
    const today = todayIso();
    const sorted = [...data.items].filter((i) => i.location?.name && i.status !== 'cancelled').sort((a, b) => Number(b.day === today) - Number(a.day === today));
    return [...new Map(sorted.map((i) => [i.location!.name, i.location!])).values()].slice(0, 10);
  }, [data]);

  if (!data) return null;
  const warning = photo ? Validator.storyItemDate(photo.takenAt, data.trip) : null;

  const pick = async (source: 'library' | 'camera') => {
    setError(null);
    setBusy(true);
    try {
      const p = await pickPhoto(source);
      if (p) setPhoto(p);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    setError(null);
    try {
      addMemory(data.trip, { kind, caption, placeName: place || null, location: placeObj && placeObj.name === place ? placeObj : null, photo: kind === 'photo' ? photo : null });
      haptic.success();
      toast(kind === 'checkin' ? `Checked in at ${place}.` : 'Added to the Story Board.', { tone: 'success' });
      navigation.goBack();
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title="Add a memory" onClose={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <View style={{ marginTop: 8, marginBottom: 16 }}>
            <Segmented
              accessibilityLabel="Memory type"
              value={kind}
              onChange={setKind}
              options={[
                { id: 'photo', label: 'Photo', emoji: '📸' },
                { id: 'checkin', label: 'Check-in', emoji: '📍' },
                { id: 'note', label: 'Note', emoji: '✍️' },
              ]}
            />
          </View>

          {kind === 'photo' ? (
            <>
              {photo ? (
                <Image source={{ uri: `data:image/jpeg;base64,${photo.thumbBase64}` }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 24, marginBottom: 12 }} contentFit="cover" accessibilityLabel="Selected photo" />
              ) : null}
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>
                <PrimaryButton label={photo ? 'Choose another' : 'Choose photo'} icon="images-outline" size="md" variant="secondary" style={{ flex: 1 }} busy={busy} onPress={() => pick('library')} />
                <PrimaryButton label="Camera" icon="camera-outline" size="md" variant="secondary" style={{ flex: 1 }} onPress={() => pick('camera')} />
              </View>
              {warning ? <InlineError tone="info" message={warning} /> : null}
              <Text style={[type.caption, { color: colors.subtle, marginBottom: 12 }]}>
                The crew gets a small preview. Your full-resolution photo stays on this phone{photo ? ` · taken ${isoFromEpoch(photo.takenAt)}` : ''}.
              </Text>
            </>
          ) : null}

          {kind !== 'note' ? (
            <>
              <ValidatedInput label={kind === 'checkin' ? 'Where are you?' : 'Place (optional)'} icon="location-outline" value={place} onChangeText={(t) => { setPlace(t); setPlaceObj(null); }} placeholder="e.g. Trastevere" maxLength={60} />
              {places.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                  {places.map((p) => (
                    <Chip key={p.name} label={p.name} size="sm" selected={place === p.name} onPress={() => { setPlace(p.name); setPlaceObj(p); }} />
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
          <ValidatedInput label={kind === 'note' ? 'Your note' : 'Caption (optional)'} value={caption} onChangeText={setCaption} multiline maxLength={280} placeholder={kind === 'note' ? 'What should the crew remember?' : 'Say something about it'} />
          {kind === 'checkin' ? <Text style={[type.caption, { color: colors.subtle }]}>Check-ins only record the place name you choose — no GPS tracking. Trip Burn removes places after the trip.</Text> : null}
          {error ? <InlineError message={error} /> : null}
        </ScrollView>
        <CtaBar>
          <PrimaryButton label="Add to Story Board" icon="add" onPress={save} />
        </CtaBar>
      </SafeAreaView>
    </View>
  );
}
