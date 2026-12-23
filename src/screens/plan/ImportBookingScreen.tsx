import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ImportResultCard } from '@/components/ImportResultCard';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { ValidatedInput } from '@/components/ValidatedInput';
import type { BookingRow } from '@/logic/aiImport';
import { formatDay } from '@/logic/dates';
import type { RootScreenProps } from '@/navigation/types';
import { ensureAiConsent } from '@/services/aiConsent';
import { haptic } from '@/services/haptics';
import { pickBookingPdf, pickBookingScreenshot } from '@/services/importPickers';
import { aiImportAvailable, type BookingInput, importBooking } from '@/services/importService';
import { saveItem } from '@/services/itineraryService';
import { errorMessage } from '@/services/me';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

type Phase = { kind: 'choose' } | { kind: 'reading' } | { kind: 'found'; rows: BookingRow[] };

const when = (r: BookingRow) => {
  const d = r.draft;
  if (!d.day) return null;
  const range = d.kind === 'lodging' && d.endDay ? `${formatDay(d.day)} – ${formatDay(d.endDay)}` : formatDay(d.day);
  return d.startTime ? `${range} · ${d.kind === 'lodging' ? 'check-in ' : ''}${d.startTime}` : range;
};

/** Paste, screenshot or PDF a flight or hotel confirmation → tick what to put on the plan. */
export default function ImportBookingScreen({ navigation, route }: RootScreenProps<'ImportBooking'>) {
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const [ai] = useState(aiImportAvailable);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const read = async (getInput: () => Promise<BookingInput | null>) => {
    if (!data) return;
    setError(null);
    try {
      if (!(await ensureAiConsent(data.uid))) return;
      const input = await getInput();
      if (!input) return;
      setPhase({ kind: 'reading' });
      const rows = await importBooking(data.trip, input);
      setPicked(new Set(rows.flatMap((r, i) => (r.addable ? [i] : []))));
      setPhase({ kind: 'found', rows });
      haptic[rows.length ? 'success' : 'warn']();
    } catch (e) {
      setPhase({ kind: 'choose' });
      setError(errorMessage(e, 'Import didn’t work this time. Try again.'));
      haptic.warn();
    }
  };

  const add = () => {
    if (!data || phase.kind !== 'found') return;
    setError(null);
    try {
      const chosen = phase.rows.filter((r, i) => r.addable && picked.has(i));
      for (const r of chosen) saveItem(data.trip, r.draft);
      haptic.success();
      toast(chosen.length === 1 ? 'Added to the plan.' : `Added ${chosen.length} items to the plan.`, { tone: 'success' });
      navigation.goBack();
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    }
  };

  const toggle = (i: number) => {
    haptic.select();
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const reading = phase.kind === 'reading';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title="Import a booking" onClose={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {!ai ? (
            <Text style={[type.body, { color: colors.subtle, marginTop: 8 }]}>
              Booking import needs an online account. Sign in with email to have Atlas read your flight and hotel confirmations.
            </Text>
          ) : phase.kind === 'found' ? (
            <>
              <Text style={[type.overline, { color: colors.subtle, marginTop: 8, marginBottom: 8 }]}>
                {phase.rows.length === 0 ? 'Nothing found' : phase.rows.length === 1 ? 'Found 1 booking' : `Found ${phase.rows.length} bookings`}
              </Text>
              {phase.rows.length === 0 ? (
                <Text style={[type.body, { color: colors.subtle }]}>No flights or stays in that one. Try the confirmation email itself, or a screenshot of the booking page.</Text>
              ) : (
                phase.rows.map((r, i) => (
                  <ImportResultCard
                    key={i}
                    title={r.label}
                    subtitle={when(r) ?? 'Date unknown'}
                    note={r.draft.details?.confirmationCode ? `Confirmation ${r.draft.details.confirmationCode}` : null}
                    warning={r.warning}
                    emoji={r.draft.emoji}
                    checked={picked.has(i)}
                    enabled={r.addable}
                    onToggle={() => toggle(i)}
                  />
                ))
              )}
              <PrimaryButton label="Import another" icon="refresh" variant="secondary" size="md" onPress={() => setPhase({ kind: 'choose' })} style={{ marginTop: 8 }} />
            </>
          ) : (
            <>
              <Text style={[type.body, { color: colors.subtle, marginTop: 8, marginBottom: 16 }]}>
                Got a flight or hotel confirmation? Paste the email, or pick a screenshot or PDF. Atlas reads it once, shows you what it found, and adds only what you tick.
              </Text>
              <ValidatedInput label="Paste the confirmation" value={text} onChangeText={setText} placeholder="Paste the email text here" multiline maxLength={60000} />
              <PrimaryButton label="Read pasted text" icon="document-text-outline" size="md" onPress={() => read(async () => ({ text }))} disabled={reading || !text.trim()} />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <PrimaryButton label="Screenshot" icon="image-outline" variant="secondary" size="md" onPress={() => read(pickBookingScreenshot)} disabled={reading} style={{ flex: 1 }} />
                <PrimaryButton label="PDF" icon="document-outline" variant="secondary" size="md" onPress={() => read(pickBookingPdf)} disabled={reading} style={{ flex: 1 }} />
              </View>
              {reading ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20 }} accessibilityLiveRegion="polite">
                  <ActivityIndicator color={colors.accentText} />
                  <Text style={[type.bodySm, { color: colors.subtle, marginLeft: 10 }]}>Reading your confirmation…</Text>
                </View>
              ) : null}
              <Text style={[type.caption, { color: colors.muted, marginTop: 20 }]}>
                What you send is read by an AI (Anthropic’s Claude). Atlas doesn’t keep it; only the items you add are saved to the trip.
              </Text>
            </>
          )}
          <View style={{ marginTop: 16 }}>{error ? <InlineError message={error} /> : null}</View>
        </ScrollView>
        {phase.kind === 'found' && phase.rows.length > 0 ? (
          <CtaBar>
            <PrimaryButton label={picked.size === 1 ? 'Add 1 to the plan' : `Add ${picked.size} to the plan`} icon="add" onPress={add} disabled={picked.size === 0} />
          </CtaBar>
        ) : null}
      </SafeAreaView>
    </View>
  );
}
