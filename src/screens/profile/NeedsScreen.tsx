import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Chip } from '@/components/Chip';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen, SectionTitle } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { TopBar } from '@/components/TopBar';
import { ValidatedInput } from '@/components/ValidatedInput';
import { ALL_NEEDS, NEED_INFO } from '@/logic/needs';
import type { NeedFlag } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { loadNeeds, saveNeeds } from '@/services/needsService';
import { useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';

const GROUPS: { id: 'diet' | 'access' | 'rhythm'; title: string }[] = [
  { id: 'diet', title: 'Food & drink' },
  { id: 'access', title: 'Getting around' },
  { id: 'rhythm', title: 'Rhythm & party' },
];

/** Traveler Needs: private by default; the group only sees counts unless you choose to share your name. */
export default function NeedsScreen({ navigation }: RootScreenProps<'Needs'>) {
  useScreenTips('needs');
  const { colors, type } = useTheme();
  const multiGen = useSettingsStore((s) => s.multiGen);
  const [flags, setFlags] = useState<NeedFlag[]>([]);
  const [notes, setNotes] = useState('');
  const [share, setShare] = useState<'anon' | 'named'>('anon');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadNeeds()
      .then((n) => {
        setFlags(n.flags);
        setNotes(n.notes ?? '');
        setShare(n.shareName ? 'named' : 'anon');
      })
      .catch(() => undefined);
  }, []);

  const toggle = (f: NeedFlag) => setFlags((l) => (l.includes(f) ? l.filter((x) => x !== f) : [...l, f]));

  const save = async () => {
    setBusy(true);
    try {
      await saveNeeds({ flags, notes, shareName: share === 'named' });
      haptic.success();
      toast('Saved. Your trips see the update.', { tone: 'success' });
      navigation.goBack();
    } catch {
      toast('Couldn’t save right now.', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <TopBar title="My needs" subtitle="Helps the crew plan for everyone" />
      <InlineError tone="info" message="Activities that clash with someone’s needs (stairs, late nights, seafood…) get a gentle badge — without naming anyone unless they choose to." />
      {GROUPS.map((g, i) => {
        const group = (
        <View key={g.id}>
          <SectionTitle title={g.title} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ALL_NEEDS.filter((f) => NEED_INFO[f].group === g.id).map((f) => (
              <Chip key={f} label={NEED_INFO[f].label} emoji={NEED_INFO[f].emoji} selected={flags.includes(f)} onPress={() => toggle(f)} />
            ))}
          </View>
        </View>
        );
        return i === 0 ? (
          <TourTarget key={g.id} id="needs.list">
            {group}
          </TourTarget>
        ) : (
          group
        );
      })}

      <SectionTitle title="Who can see it" />
      <TourTarget id="needs.privacy">
      <Segmented
        accessibilityLabel="Who can see my needs"
        value={share}
        onChange={setShare}
        options={[
          { id: 'anon', label: 'Counts only', emoji: '🙈' },
          { id: 'named', label: 'Show my name', emoji: '👋' },
        ]}
      />
      </TourTarget>
      <View style={{ flexDirection: 'row', marginTop: 12 }}>
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.subtle} style={{ marginRight: 8, marginTop: 1 }} />
        <Text style={[type.bodySm, { color: colors.subtle, flex: 1 }]}>
          {share === 'anon' ? 'The crew sees “2 vegetarian · 1 limited mobility” — not who.' : 'The crew sees your name next to your needs, so they can ask you directly.'} Notes below never leave this phone.
        </Text>
      </View>

      <View style={{ marginTop: 16 }}>
        <ValidatedInput label="Private notes (only you)" value={notes} onChangeText={setNotes} multiline maxLength={300} placeholder="e.g. Bring EpiPen, prefer ground-floor rooms" />
      </View>

      <SectionTitle title="Easier to use" />
      <Text style={[type.bodySm, { color: colors.subtle, marginBottom: 12 }]}>
        Travelling with grandparents or kids? Easy mode turns on larger text, bigger buttons, stronger contrast and calmer motion in one tap{multiGen ? ' — and it’s already on.' : '.'}
      </Text>
      <PrimaryButton label="Display & accessibility" icon="contrast-outline" variant="secondary" size="md" onPress={() => navigation.navigate('Preferences')} />

      <View style={{ marginTop: 24 }}>
        <PrimaryButton label="Save my needs" icon="checkmark" busy={busy} onPress={save} />
      </View>
    </Screen>
  );
}
