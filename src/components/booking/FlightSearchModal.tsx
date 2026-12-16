import { useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTourBlock } from '@/components/tour/useTourBlock';
import { AIRPORTS } from '@/data/airports';
import { todayIso } from '@/logic/dates';
import { endpointFor, endpointLabel, MAX_PASSENGERS } from '@/logic/flightSearch';
import type { Cabin, FlightEndpoint, TripType } from '@/models/booking';
import { haptic } from '@/services/haptics';
import { useCalmMotion, useTheme } from '@/theme/theme';
import type { FlightFormVM } from '@/viewmodels/useFlightForm';
import { DayStrip } from '../DayStrip';
import { IconButton } from '../IconButton';
import { PressableScale } from '../PressableScale';
import { PrimaryButton } from '../PrimaryButton';
import { Segmented } from '../Segmented';
import { Stepper } from '../Stepper';
import { PickedPlace, PlacePickerSheet } from './PlacePickerSheet';

const TRIP_TYPES: { id: TripType; label: string }[] = [
  { id: 'round', label: 'Round trip' },
  { id: 'oneway', label: 'One way' },
];
const CABINS: { id: Cabin; label: string }[] = [
  { id: 'economy', label: 'Economy' },
  { id: 'premium', label: 'Premium' },
  { id: 'business', label: 'Business' },
];
const STEPS = [
  { name: 'Where', title: 'Where are you flying?' },
  { name: 'When', title: 'When are you going?' },
  { name: 'Who', title: 'Who’s flying?' },
] as const;

/**
 * The flight search, one question at a time: where → when → who. Each step only shows its own
 * fields and its own problem, and "Next" moves on once that step makes sense. The last step runs
 * the search. Everything typed lives in the flight draft, so closing and reopening keeps it.
 */
export function FlightSearchModal({ visible, vm, onClose, onSearch }: { visible: boolean; vm: FlightFormVM; onClose: () => void; onSearch: () => void }) {
  useTourBlock(visible);
  const { colors, type, highContrast } = useTheme();
  const insets = useSafeAreaInsets();
  const calm = useCalmMotion();
  const [step, setStep] = useState(0);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const { form, errors, edit } = vm;

  if (!form) return null;
  const stepProblem = step === 0 ? (errors.from ?? errors.to) : step === 1 ? (errors.depart ?? errors.return) : errors.passengers;
  const last = step === STEPS.length - 1;
  const close = () => {
    setStep(0);
    onClose();
  };
  const next = () => {
    if (stepProblem) {
      haptic.warn();
      return;
    }
    if (!last) setStep(step + 1);
    else {
      setStep(0);
      onSearch();
    }
  };
  const pickPlace = (p: PickedPlace) => {
    const e = endpointFor(p, AIRPORTS);
    edit(picking === 'from' ? { from: e } : { to: e });
    setPicking(null);
  };
  const line = highContrast ? colors.outline : colors.border;

  return (
    <Modal visible={visible} animationType={calm ? 'fade' : 'slide'} presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Platform.OS === 'ios' ? 8 : insets.top + 8 }}>
        {/* Header: close, which step, a quiet progress line. */}
        <View style={styles.header}>
          <IconButton icon="close" size={44} accessibilityLabel="Close search" onPress={close} />
          <Text accessibilityLiveRegion="polite" style={[type.label, { color: colors.subtle, flex: 1, textAlign: 'center' }]}>
            Step {step + 1} of {STEPS.length} · {STEPS[step].name}
          </Text>
          <View style={{ width: 44 }} />
        </View>
        <View aria-hidden style={styles.progress}>
          {STEPS.map((s, i) => (
            <View key={s.name} style={[styles.bar, { backgroundColor: i <= step ? colors.primary : colors.surfaceRaised }]} />
          ))}
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={[type.h1, { color: colors.text, marginBottom: 24 }]}>
            {STEPS[step].title}
          </Text>

          {step === 0 ? (
            <View style={[styles.box, { borderColor: line, borderWidth: highContrast ? 1.5 : 1 }]}>
              <PlaceField label="From" icon="airplane-outline" value={form.from} placeholder="Your city or airport" onPress={() => setPicking('from')} />
              <View style={[styles.divider, { backgroundColor: line }]} />
              <PlaceField label="To" icon="location-outline" value={form.to} placeholder="Where the trip is" onPress={() => setPicking('to')} />
              <IconButton icon="swap-vertical" size={44} accessibilityLabel="Swap from and to" onPress={() => edit({ from: form.to, to: form.from })} style={styles.swap} />
            </View>
          ) : null}

          {step === 1 ? (
            <>
              <Segmented accessibilityLabel="Trip type" value={form.tripType} onChange={(tripType) => edit({ tripType })} options={TRIP_TYPES} />
              <Text style={[type.overline, { color: colors.subtle, marginTop: 32, marginBottom: 12 }]}>Depart</Text>
              <DayStrip start={vm.first} end={vm.tripEnd} value={form.departDay} onChange={(departDay) => edit({ departDay })} today={todayIso()} />
              {form.tripType === 'round' ? (
                <>
                  <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 12 }]}>Return</Text>
                  <DayStrip start={form.departDay} end={vm.last} value={form.returnDay} onChange={(returnDay) => edit({ returnDay })} today={todayIso()} />
                </>
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <View style={[styles.box, { borderColor: line, borderWidth: highContrast ? 1.5 : 1, paddingVertical: 8 }]}>
                <Stepper label="Travelers" value={form.passengers} onChange={(passengers) => edit({ passengers })} min={1} max={MAX_PASSENGERS} step={1} />
              </View>
              <Text style={[type.bodySm, { color: colors.subtle, marginTop: 12 }]}>Everyone on one search flies together. Crew from other cities can search on their own.</Text>
              <Text style={[type.overline, { color: colors.subtle, marginTop: 32, marginBottom: 12 }]}>Cabin</Text>
              <Segmented accessibilityLabel="Cabin" value={form.cabin} onChange={(cabin) => edit({ cabin })} options={CABINS} />
            </>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { borderColor: line, paddingBottom: Math.max(insets.bottom, 16) }]}>
          {stepProblem ? (
            <View accessibilityLiveRegion="polite" style={[styles.problem]}>
              <Ionicons name="information-circle-outline" size={18} color={colors.text} style={{ marginRight: 8 }} />
              <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>{stepProblem}</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {step > 0 ? <PrimaryButton label="Back" variant="secondary" size="md" style={{ flex: 1 }} onPress={() => setStep(step - 1)} /> : null}
            <PrimaryButton
              label={last ? 'Search flights' : 'Next'}
              trailingIcon={last ? 'search' : 'arrow-forward'}
              size="md"
              style={{ flex: 2 }}
              disabled={!!stepProblem}
              accessibilityHint={stepProblem ?? undefined}
              onPress={next}
            />
          </View>
        </View>

        <PlacePickerSheet visible={picking !== null} title={picking === 'from' ? 'Flying from' : 'Flying to'} onClose={() => setPicking(null)} onPick={pickPlace} shortcuts={vm.shortcuts} />
      </View>
    </Modal>
  );
}

function PlaceField({ label, icon, value, placeholder, onPress }: { label: string; icon: 'airplane-outline' | 'location-outline'; value: FlightEndpoint | null; placeholder: string; onPress: () => void }) {
  const { colors, type } = useTheme();
  return (
    <PressableScale onPress={onPress} scaleTo={0.99} feedback="select" accessibilityRole="button" accessibilityLabel={`${label}: ${value ? endpointLabel(value) : 'not chosen'}`} accessibilityHint="Opens a search for a city or airport" style={styles.field}>
      <Ionicons name={icon} size={20} color={colors.subtle} />
      <View style={{ flex: 1, marginLeft: 16, marginRight: 56 }}>
        <Text style={[type.caption, { color: colors.subtle }]}>{label}</Text>
        <Text style={[type.h3, { color: value ? colors.text : colors.subtle, marginTop: 2 }]} numberOfLines={2}>
          {value ? endpointLabel(value) : placeholder}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  progress: { flexDirection: 'row', gap: 6, paddingHorizontal: 24, marginTop: 12 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  box: { borderRadius: 20, paddingHorizontal: 16 },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 76 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 36 },
  swap: { position: 'absolute', right: 12, top: 54 },
  footer: { paddingHorizontal: 24, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth },
  problem: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
});
