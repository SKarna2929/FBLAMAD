import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card } from '@/components/Card';
import { Divider, ListRow } from '@/components/ListRow';
import { Screen, SectionTitle } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { SettingSwitch } from '@/components/SettingSwitch';
import { TopBar } from '@/components/TopBar';
import { useDataStore } from '@/data/session';
import { formatInstant } from '@/logic/dates';
import type { RootScreenProps } from '@/navigation/types';
import { confirmAction } from '@/services/dialog';
import { hasSampleTrips, loadSampleTrips, resetSampleTrips } from '@/services/demoService';
import { haptic } from '@/services/haptics';
import { Appearance, TextSize, useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';

const TEXT_SIZES: { id: TextSize; label: string }[] = [
  { id: 'default', label: 'Standard' },
  { id: 'large', label: 'Large' },
  { id: 'larger', label: 'Larger' },
];

const EASY = 'On while Easy mode is on';

/**
 * Display & accessibility: one place to make the app easier to see, read and use. Easy mode turns
 * on everything at once; each part can also be chosen on its own. Changes apply straight away and
 * stay on this phone.
 */
export default function PreferencesScreen(_props: RootScreenProps<'Preferences'>) {
  const { colors, type, textScale } = useTheme();
  const s = useSettingsStore();
  const mode = useDataStore((d) => d.mode);
  const online = useDataStore((d) => d.online);
  const pending = useDataStore((d) => d.pending);
  const lastSyncedAt = useDataStore((d) => d.lastSyncedAt);
  const ready = useDataStore((d) => d.ready);
  const samples = ready && hasSampleTrips();
  const easy = s.multiGen;

  const reset = async () => {
    if (!(await confirmAction('Reset sample trips?', 'The four sample trips are rebuilt with fresh dates and timers (including the 90-second deadline demo). Your own trips aren’t touched.', 'Reset'))) return;
    resetSampleTrips();
    haptic.success();
    toast('Sample trips reset.', { tone: 'success' });
  };

  return (
    <Screen>
      <TopBar title="Display & accessibility" />
      <Text style={[type.body, { color: colors.subtle }]}>Make the app easier to see, read and use. Changes apply straight away and stay on this phone.</Text>

      <SectionTitle title="Easy mode" />
      <Card padded={false}>
        <SettingSwitch
          icon="accessibility-outline"
          title="Easy mode"
          body="Larger text, bigger buttons, stronger contrast and calmer motion, all at once. Great for grandparents, kids and sunny streets."
          value={easy}
          onChange={(v) => {
            s.setMultiGen(v);
            toast(v ? 'Easy mode is on.' : 'Easy mode is off.', { tone: 'success' });
          }}
        />
      </Card>

      <SectionTitle title="Text size" />
      <Segmented<TextSize> accessibilityLabel="Text size" value={s.textSize} onChange={(textSize) => s.setAccessibility({ textSize })} options={TEXT_SIZES} />
      <Card style={{ marginTop: 12 }}>
        <View accessible accessibilityLabel={`Preview at ${Math.round(textScale * 100)} percent: Meet at Termini at 8:00 AM on day 2.`}>
          <Text style={[type.caption, { color: colors.subtle }]}>Preview · {Math.round(textScale * 100)}%</Text>
          <Text style={[type.h3, { color: colors.text, marginTop: 4 }]}>Day 2 · Rome</Text>
          <Text style={[type.body, { color: colors.text, marginTop: 4 }]}>Meet at Termini at 8:00 AM, then the Colosseum at 9:30.</Text>
        </View>
      </Card>
      <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>
        {easy ? 'Easy mode always uses at least the Large size. ' : ''}Text also grows with your phone’s own text-size setting.
      </Text>

      <SectionTitle title="Seeing and using" />
      <Card padded={false}>
        <SettingSwitch icon="hand-left-outline" title="Bigger buttons" body="Every button and control at least 56 points, easier to hit." value={easy || s.largeTargets} disabled={easy} note={easy ? EASY : undefined} onChange={(largeTargets) => s.setAccessibility({ largeTargets })} />
        <Divider inset={68} />
        <SettingSwitch icon="contrast-outline" title="Stronger contrast" body="Darker secondary text, and an outline around every card and control." value={easy || s.highContrast} disabled={easy} note={easy ? EASY : undefined} onChange={(highContrast) => s.setAccessibility({ highContrast })} />
        <Divider inset={68} />
        <SettingSwitch icon="pause-circle-outline" title="Reduce motion" body="Things fade in place instead of sliding, zooming or pulsing. Your phone’s Reduce Motion is followed too." value={easy || s.reduceMotion} disabled={easy} note={easy ? EASY : undefined} onChange={(reduceMotion) => s.setAccessibility({ reduceMotion })} />
        <Divider inset={68} />
        <SettingSwitch icon="phone-portrait-outline" title="Haptic feedback" body="A light tap you can feel when you press buttons and pick things." value={s.haptics} onChange={(haptics) => s.setAccessibility({ haptics })} />
      </Card>

      <SectionTitle title="Appearance" />
      <Segmented<Appearance>
        accessibilityLabel="Appearance"
        value={s.appearance}
        onChange={s.setAppearance}
        options={[
          { id: 'light', label: 'Light' },
          { id: 'dark', label: 'Dark' },
          { id: 'system', label: 'Match phone' },
        ]}
      />
      <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Light is easiest to read in bright sun; Dark is easier on the eyes at night. Both meet WCAG AA contrast.</Text>

      <SectionTitle title="Screen readers" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <Ionicons name="volume-high-outline" size={20} color={colors.text} style={{ marginRight: 12, marginTop: 2 }} accessibilityElementsHidden importantForAccessibility="no" />
          <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>
            Works with VoiceOver and TalkBack. Every button has a name, selected things say they’re selected, and new results, errors and confirmations are read out as they appear.
          </Text>
        </View>
      </Card>

      <SectionTitle title="Your data" />
      <Card padded={false}>
        <ListRow icon={mode === 'demo' ? 'phone-portrait-outline' : 'cloud-done-outline'} label={mode === 'demo' ? 'Demo mode · saved on this phone' : 'Cloud sync'} sublabel={mode === 'demo' ? 'Works with zero signal. Add Firebase keys for cloud accounts.' : online ? (pending ? `${pending} changes uploading` : lastSyncedAt ? `Synced ${formatInstant(lastSyncedAt)}` : 'Connected') : `Offline · ${pending} changes waiting`} />
        <Divider />
        <ListRow icon="server-outline" label="Stored in SQLite on this phone" sublabel="Everything opens instantly and works offline." />
        <Divider />
        {samples ? (
          <ListRow icon="refresh-outline" label="Reset sample trips" sublabel="Fresh dates and demo timers" onPress={reset} />
        ) : (
          <ListRow
            icon="sparkles-outline"
            label="Load sample trips"
            sublabel="One trip for each stage: Dream, Plan, Go, Remember"
            onPress={() => {
              loadSampleTrips();
              toast('Sample trips loaded.', { tone: 'success' });
            }}
          />
        )}
      </Card>
    </Screen>
  );
}
