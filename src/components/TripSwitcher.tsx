import { ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatRange } from '@/logic/dates';
import { STAGES } from '@/logic/lifecycle';
import { useSettingsStore } from '@/stores/settingsStore';
import { tripCover } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import { TripSummary, useMyTrips } from '@/viewmodels/useTrips';
import { EmptyState } from './EmptyState';
import { IconButton } from './IconButton';
import { PressableScale } from './PressableScale';
import { PrimaryButton } from './PrimaryButton';
import { Sheet } from './Sheet';

/**
 * Apple-style large title for the trip tabs: the tab's own title, with the current trip as a
 * tappable subtitle ("Rome with the crew ⌄") that opens the trip picker.
 */
export function TabTitle({ title, current, right, overline }: { title: string; current: TripSummary | null; right?: ReactNode; overline?: string }) {
  const { colors, type } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginTop: 12, marginBottom: 16, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        {overline ? <Text style={[type.overline, { color: colors.subtle, marginBottom: 2 }]}>{overline}</Text> : null}
        <Text accessibilityRole="header" style={[type.h1, { color: colors.text }]}>
          {title}
        </Text>
        {current ? (
          <PressableScale
            onPress={() => setOpen(true)}
            scaleTo={0.97}
            feedback="select"
            accessibilityRole="button"
            accessibilityLabel={`Showing ${current.trip.name}. Double tap to switch trips.`}
            style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 44, paddingRight: 8 }}
          >
            <Text style={[type.bodySm, { color: colors.subtle }]} numberOfLines={1}>
              {current.trip.name}
            </Text>
            <Ionicons name="chevron-down" size={15} color={colors.subtle} style={{ marginLeft: 4 }} />
          </PressableScale>
        ) : null}
      </View>
      {current ? (
        <PressableScale onPress={() => setOpen(true)} scaleTo={0.92} accessibilityRole="button" accessibilityLabel="Switch trip" style={{ marginRight: right ? 10 : 0 }}>
          <Image source={tripCover(current.trip)} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: colors.surface }} contentFit="cover" accessible={false} alt="" />
        </PressableScale>
      ) : null}
      {right}
      {current ? <TripPickerSheet visible={open} onClose={() => setOpen(false)} currentId={current.trip.id} /> : null}
    </View>
  );
}

/**
 * Header for the Plan and Budget tabs: a round button on the left that switches trip, the trip's
 * name centred with the tab and dates under it, and the tab's action button on the right.
 *
 * Use inside a `Screen` with `edges={[]}` — the header supplies its own top safe-area padding.
 */
export function TripBand({ title, current, right }: { title: string; current: TripSummary | null; right?: ReactNode }) {
  const { colors, type, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  return (
    <View style={[bandStyles.bar, { marginBottom: spacing.lg, paddingTop: insets.top + spacing.sm }]}>
      {current ? <IconButton icon="swap-horizontal" accessibilityLabel="Switch trip" onPress={() => setOpen(true)} /> : <View style={bandStyles.side} />}
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={current ? `${title}. Showing ${current.trip.name}, ${formatRange(current.trip.startDate, current.trip.endDate)}, ${STAGES[current.stage].status}.` : title}
        style={{ flex: 1, marginHorizontal: 12, alignItems: 'center' }}
      >
        <Text style={[type.h3, { color: colors.text, textAlign: 'center' }]} numberOfLines={1}>
          {current ? current.trip.name : title}
        </Text>
        <Text style={[type.caption, { color: colors.subtle, marginTop: 2, textAlign: 'center' }]} numberOfLines={1}>
          {current ? `${title} · ${formatRange(current.trip.startDate, current.trip.endDate)}` : 'Together We Go'}
        </Text>
      </View>
      {right ?? <View style={bandStyles.side} />}
      {current ? <TripPickerSheet visible={open} onClose={() => setOpen(false)} currentId={current.trip.id} /> : null}
    </View>
  );
}

/** The round black action button on the right of the header (add a plan, add an expense). */
export function BandButton({ icon, accessibilityLabel, onPress }: { icon: keyof typeof Ionicons.glyphMap; accessibilityLabel: string; onPress: () => void }) {
  return <IconButton icon={icon} variant="accent" size={48} accessibilityLabel={accessibilityLabel} onPress={onPress} />;
}

const bandStyles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center' },
  side: { width: 48, height: 48 },
});

export function TripPickerSheet({ visible, onClose, currentId }: { visible: boolean; onClose: () => void; currentId: string }) {
  const { colors, type } = useTheme();
  const trips = useMyTrips();
  const setCurrent = useSettingsStore((s) => s.setCurrentTrip);
  const navigation = useNavigation();
  return (
    <Sheet visible={visible} onClose={onClose} title="Switch trip">
      {trips.map((t) => {
        const selected = t.trip.id === currentId;
        return (
          <PressableScale
            key={t.trip.id}
            onPress={() => {
              setCurrent(t.trip.id);
              onClose();
            }}
            scaleTo={0.98}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            accessibilityLabel={`${t.trip.name}, ${STAGES[t.stage].status}`}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}
          >
            <Image source={tripCover(t.trip)} style={{ width: 48, height: 48, borderRadius: 14 }} contentFit="cover" accessible={false} alt="" />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[type.h3, { color: colors.text }]}>{t.trip.name}</Text>
              <Text style={[type.caption, { color: colors.subtle }]}>
                {STAGES[t.stage].status} · {formatRange(t.trip.startDate, t.trip.endDate)}
              </Text>
            </View>
            {selected ? <Ionicons name="checkmark-circle" size={24} color={colors.primary} /> : null}
          </PressableScale>
        );
      })}
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
        <PrimaryButton
          label="New trip"
          icon="add"
          size="md"
          style={{ flex: 1 }}
          onPress={() => {
            onClose();
            navigation.navigate('CreateTrip');
          }}
        />
        <PrimaryButton
          label="Join"
          icon="key-outline"
          variant="secondary"
          size="md"
          style={{ flex: 1 }}
          onPress={() => {
            onClose();
            navigation.navigate('JoinTrip');
          }}
        />
      </View>
    </Sheet>
  );
}

/** Shown on trip tabs when you aren't on any trip yet. */
export function NoTripState({ what }: { what: string }) {
  const navigation = useNavigation();
  return (
    <EmptyState
      icon="compass-outline"
      title="No trip yet"
      message={`Create a trip or join one with a code — ${what} shows up here.`}
      action={
        <View style={{ gap: 12 }}>
          <PrimaryButton label="Create a trip" icon="add" onPress={() => navigation.navigate('CreateTrip')} />
          <PrimaryButton label="Join with a code" icon="key-outline" variant="secondary" onPress={() => navigation.navigate('JoinTrip')} />
        </View>
      }
    />
  );
}
