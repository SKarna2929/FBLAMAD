import { Fragment, useState } from 'react';
import { Text, View } from 'react-native';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { Divider, ListRow } from '@/components/ListRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen, SectionTitle } from '@/components/Screen';
import { Stepper } from '@/components/Stepper';
import { TopBar } from '@/components/TopBar';
import { ValidatedInput } from '@/components/ValidatedInput';
import { formatDay } from '@/logic/dates';
import { burnSchedule } from '@/logic/tripBurn';
import type { TripBurnPolicy } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { confirmAction } from '@/services/dialog';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { refreshComfortZone } from '@/services/moneyService';
import { deleteTrip, removeMember, reopenDeck, updateBurnPolicy, updateTrip } from '@/services/tripService';
import { Validator } from '@/services/validator';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

export default function TripSettingsScreen({ navigation, route }: RootScreenProps<'TripSettings'>) {
  useScreenTips('tripSettings');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const [name, setName] = useState(data?.trip.name ?? '');
  const [destination, setDestination] = useState(data?.trip.destination ?? '');
  const [burn, setBurn] = useState<TripBurnPolicy>(data?.trip.burn ?? { locationAfterDays: 7, personalAfterDays: 30, keepStoryBoard: true });
  const [error, setError] = useState<string | null>(null);

  if (!data) {
    return (
      <Screen>
        <TopBar title="Trip settings" />
        <EmptyState icon="map-outline" title="Trip not found" message="It may have been deleted, or you’re no longer a member." />
      </Screen>
    );
  }
  const { trip, isOrganizer, members, uid } = data;
  const schedule = burnSchedule({ endDate: trip.endDate, burn });
  const dirty = name !== trip.name || destination !== trip.destination;
  const burnDirty = JSON.stringify(burn) !== JSON.stringify(trip.burn);

  const run = (fn: () => void, ok: string) => {
    setError(null);
    try {
      fn();
      haptic.success();
      toast(ok, { tone: 'success' });
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    }
  };

  const leave = async () => {
    const last = members.length === 1;
    const ok = await confirmAction(
      last ? 'Leave and delete?' : 'Leave this trip?',
      last ? 'You’re the last traveler, so the trip will be deleted.' : isOrganizer ? 'The longest-standing traveler becomes the organizer.' : 'You can rejoin later with the invite code.',
      'Leave',
    );
    if (!ok) return;
    run(() => removeMember(trip, uid), 'You left the trip.');
    navigation.popToTop();
  };

  const remove = async (memberUid: string, memberName: string) => {
    const ok = await confirmAction(`Remove ${memberName}?`, 'Their swipes stop counting and they lose access to the trip.', 'Remove');
    if (ok) run(() => removeMember(trip, memberUid), `${memberName} was removed.`);
  };

  const destroy = async () => {
    const ok = await confirmAction('Delete this trip?', 'Everything — itinerary, expenses, feed and memories — is deleted for everyone. This can’t be undone.', 'Delete trip');
    if (!ok) return;
    run(() => deleteTrip(trip), 'Trip deleted.');
    navigation.popToTop();
  };

  return (
    <Screen>
      <TopBar title="Trip settings" subtitle={trip.name} />
      {error ? <InlineError message={error} /> : null}

      <SectionTitle title={`Travelers · ${members.length}`} />
      <TourTarget id="tripSettings.travelers">
      <Card padded={false}>
        {members.map((m, i) => (
          <Fragment key={m.uid}>
            {i > 0 ? <Divider /> : null}
            <ListRow
              left={<Avatar config={m.avatar} size={40} framing="head" accessibilityLabel="" />}
              label={m.uid === uid ? `${m.displayName} (you)` : m.displayName}
              sublabel={m.uid === trip.organizerUid ? 'Organizer' : 'Traveler'}
              right={isOrganizer && m.uid !== uid ? <IconButton icon="person-remove-outline" accessibilityLabel={`Remove ${m.displayName}`} onPress={() => remove(m.uid, m.displayName)} size={40} /> : undefined}
            />
          </Fragment>
        ))}
      </Card>
      </TourTarget>

      {isOrganizer ? (
        <>
          <SectionTitle title="Details" />
          <ValidatedInput label="Trip name" value={name} onChangeText={setName} validator={Validator.tripName} maxLength={40} />
          <ValidatedInput label="Destination" value={destination} onChangeText={setDestination} validator={Validator.destination} maxLength={60} />
          <PrimaryButton label="Save details" icon="checkmark" size="md" disabled={!dirty} onPress={() => run(() => updateTrip(trip, { name, destination }), 'Trip details saved.')} />

          <SectionTitle title="Trip Burn" />
          <TourTarget id="tripSettings.burn">
          <Card>
            <Text style={[type.bodySm, { color: colors.subtle, marginBottom: 8 }]}>
              Sensitive data deletes itself after the trip. The Remember card shows a countdown, and the server deletes expired posts automatically.
            </Text>
            <Stepper label="Location data" value={burn.locationAfterDays} min={1} max={60} step={1} format={(v) => `${v} days`} onChange={(v) => setBurn({ ...burn, locationAfterDays: v })} />
            <Stepper label="Personal data" value={burn.personalAfterDays} min={1} max={365} step={5} format={(v) => `${v} days`} onChange={(v) => setBurn({ ...burn, personalAfterDays: v })} />
            <ListRow
              label="Keep the Story Board"
              sublabel={burn.keepStoryBoard ? 'Memories stay after personal data burns' : 'Memories delete with personal data'}
              right={<IconButton icon={burn.keepStoryBoard ? 'checkbox' : 'square-outline'} accessibilityLabel={burn.keepStoryBoard ? 'Keeping the Story Board. Tap to delete it with personal data.' : 'Deleting the Story Board. Tap to keep it.'} onPress={() => setBurn({ ...burn, keepStoryBoard: !burn.keepStoryBoard })} size={40} />}
            />
            <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>
              Locations burn on {formatDay(schedule.locationDay)} · personal data on {formatDay(schedule.personalDay)}
            </Text>
            <View style={{ marginTop: 12 }}>
              <PrimaryButton label="Save Trip Burn" icon="flame-outline" size="md" disabled={!burnDirty} onPress={() => run(() => updateBurnPolicy(trip, burn), 'Trip Burn updated.')} />
            </View>
          </Card>
          </TourTarget>

          <SectionTitle title="Lifecycle" />
          <TourTarget id="tripSettings.lifecycle">
          <Card padded={false}>
            {trip.deckClosedAt ? (
              <ListRow icon="refresh-outline" label="Reopen the swipe deck" sublabel="Back to Dream; new swipes count again" onPress={() => run(() => reopenDeck(trip), 'Deck reopened.')} />
            ) : (
              <ListRow icon="map-outline" label="Move to Plan now" sublabel="Skip ahead without closing the deck" onPress={() => run(() => updateTrip(trip, { stageOverride: 'plan' }), 'Trip moved to Plan.')} />
            )}
            <Divider />
            {trip.stageOverride === 'remember' ? (
              <ListRow icon="play-outline" label="Undo “end trip”" onPress={() => run(() => updateTrip(trip, { stageOverride: null }), 'Trip resumed.')} />
            ) : (
              <ListRow icon="flag-outline" label="End trip early" sublabel="Moves straight to Remember" onPress={() => run(() => updateTrip(trip, { stageOverride: 'remember' }), 'Trip moved to Remember.')} />
            )}
            <Divider />
            <ListRow icon="lock-open-outline" label="Refresh comfort zone" sublabel="Everyone re-publishes their budget tier" onPress={() => run(() => refreshComfortZone(trip), 'Comfort zone refreshed.')} />
          </Card>
          </TourTarget>
        </>
      ) : null}

      <SectionTitle title="Leave" />
      <Card padded={false}>
        <ListRow icon="exit-outline" label="Leave trip" onPress={leave} danger />
        {isOrganizer ? (
          <>
            <Divider />
            <ListRow icon="trash-outline" label="Delete trip for everyone" onPress={destroy} danger />
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
