import { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { CountdownPill } from '@/components/CountdownPill';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { ValidatedInput } from '@/components/ValidatedInput';
import { formatInstant } from '@/logic/dates';
import type { RootScreenProps } from '@/navigation/types';
import { confirmAction } from '@/services/dialog';
import { haptic } from '@/services/haptics';
import { authMode } from '@/services/authService';
import { createDecisionWithin, deleteDecision, lockNow, reopen } from '@/services/itineraryService';
import { errorMessage } from '@/services/me';
import { Validator } from '@/services/validator';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { nameOf, useDecisions, useTripData } from '@/viewmodels/useTripData';

const MIN = 60_000;
const PRESETS = [
  // A one-minute deadline exists only for presenting in Demo mode, never in the real app.
  ...(authMode === 'demo' ? [{ label: '1 min (demo)', ms: MIN }] : []),
  { label: '10 min', ms: 10 * MIN },
  { label: '1 hour', ms: 60 * MIN },
  { label: '1 day', ms: 24 * 60 * MIN },
  { label: '3 days', ms: 3 * 24 * 60 * MIN },
  { label: '1 week', ms: 7 * 24 * 60 * MIN },
];
const DEFAULT_PRESET = PRESETS.findIndex((p) => p.label === '1 day');

/**
 * Ghost Prevention: put a deadline on a question. Before it: a countdown. After it: anyone who
 * stayed silent is opted out automatically, so one quiet person can't stall the group.
 */
export default function DecisionScreen({ navigation, route }: RootScreenProps<'Decision'>) {
  useScreenTips('decision');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const decisions = useDecisions(data);
  const entry = route.params.decisionId ? decisions.get(route.params.decisionId) : undefined;
  const item = route.params.subjectType === 'item' ? data?.items.find((i) => i.id === route.params.refId) : undefined;
  const [title, setTitle] = useState(item ? `${item.title} — are you in?` : 'Finish swiping the deck');
  const [preset, setPreset] = useState(DEFAULT_PRESET);
  const [error, setError] = useState<string | null>(null);

  if (!data) return null;
  const { trip, isOrganizer } = data;
  const itemStart = item ? Validator.itemStartMs(item.day, item.startTime) : null;

  const guard = (fn: () => void, ok: string) => {
    setError(null);
    try {
      fn();
      haptic.success();
      toast(ok, { tone: 'success' });
      navigation.goBack();
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    }
  };

  const ms = PRESETS[preset].ms;
  const create = () => {
    guard(() => createDecisionWithin(trip, { type: route.params.subjectType, refId: route.params.refId }, title, ms, itemStart), 'Deadline set. Everyone sees the countdown.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title={entry ? 'Decision' : 'Set a deadline'} onClose={() => navigation.goBack()} />
        <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
          {error ? <InlineError message={error} /> : null}
          {entry ? (
            <>
              <Text style={[type.h1, { color: colors.text, marginTop: 8 }]}>{entry.decision.title}</Text>
              <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4, marginBottom: 12 }]}>
                Deadline {formatInstant(entry.decision.deadlineAt)}
                {entry.decision.reopenCount > 0 ? ` · reopened ${entry.decision.reopenCount}×` : ''}
              </Text>
              <TourTarget id="decision.deadline" style={{ alignSelf: 'flex-start' }}>
                <CountdownPill entry={entry} />
              </TourTarget>
              <TourTarget id="decision.silence">
              <Card style={{ marginTop: 16 }}>
                <Text style={[type.overline, { color: colors.subtle, marginBottom: 12 }]}>Answers (who, not what)</Text>
                {data.members.map((m) => {
                  const answered = entry.view.respondedUids.includes(m.uid);
                  const out = entry.view.optedOutUids.includes(m.uid);
                  return (
                    <View key={m.uid} accessible accessibilityLabel={`${nameOf(data, m.uid)}: ${answered ? 'answered' : out ? 'opted out after the deadline' : 'waiting'}`} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                      <Avatar config={m.avatar} size={36} framing="head" accessibilityLabel="" />
                      <Text style={[type.body, { color: colors.text, flex: 1, marginLeft: 12 }]}>{nameOf(data, m.uid)}</Text>
                      <Text style={[type.label, { color: answered ? colors.success : out ? colors.danger : colors.subtle }]}>{answered ? '✓ answered' : out ? '✕ opted out' : '… waiting'}</Text>
                    </View>
                  );
                })}
              </Card>
              </TourTarget>
              {isOrganizer ? (
                <>
                  <Text style={[type.overline, { color: colors.accentText, marginTop: 20, marginBottom: 8 }]}>Reopen with a new deadline</Text>
                  <Presets value={preset} onChange={setPreset} />
                  <View style={{ gap: 12, marginTop: 12 }}>
                    <PrimaryButton label={`Reopen · ${PRESETS[preset].label}`} icon="refresh" variant="secondary" onPress={() => guard(() => reopen(trip, entry.decision, Date.now() + ms), 'Reopened. Silent members count again.')} />
                    {entry.view.state !== 'locked' ? <PrimaryButton label="Lock now" icon="lock-closed-outline" variant="secondary" onPress={() => guard(() => lockNow(trip, entry.decision), 'Locked. Silent members are opted out.')} /> : null}
                    <PrimaryButton
                      label="Remove deadline"
                      icon="trash-outline"
                      variant="danger"
                      onPress={async () => {
                        if (await confirmAction('Remove this deadline?', 'Silent members will count again.', 'Remove')) guard(() => deleteDecision(trip, entry.decision), 'Deadline removed.');
                      }}
                    />
                  </View>
                </>
              ) : (
                <InlineError tone="info" message="Answer before the deadline — after it, you’re counted as out so the group can move on." />
              )}
            </>
          ) : (
            <>
              <Text style={[type.body, { color: colors.subtle, marginTop: 8, marginBottom: 16 }]}>
                Everyone sees a countdown. Anyone who hasn’t answered when it ends is opted out automatically, and shared costs re-split among the people going.
              </Text>
              <ValidatedInput label="Question" value={title} onChangeText={setTitle} validator={(v) => Validator.shortText(v, 'Question')} maxLength={60} />
              <Text style={[type.overline, { color: colors.accentText, marginBottom: 8 }]}>Answer within</Text>
              <TourTarget id="decision.deadline">
                <Presets value={preset} onChange={setPreset} />
              </TourTarget>
              {itemStart ? <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Must end before the activity starts ({formatInstant(itemStart)}).</Text> : null}
            </>
          )}
        </TourScrollView>
        {!entry && isOrganizer ? (
          <CtaBar>
            <PrimaryButton label="Start the countdown" icon="alarm" onPress={create} />
          </CtaBar>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

function Presets({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {PRESETS.map((p, i) => (
        <Chip key={p.label} label={p.label} selected={value === i} onPress={() => onChange(i)} size="sm" />
      ))}
    </View>
  );
}
