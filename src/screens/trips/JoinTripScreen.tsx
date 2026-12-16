import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { ValidatedInput } from '@/components/ValidatedInput';
import { useDataStore } from '@/data/session';
import { formatInviteCode } from '@/logic/inviteCode';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { publishNeedsToTrip } from '@/services/needsService';
import { joinTrip } from '@/services/tripService';
import { Validator } from '@/services/validator';
import { useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';

export default function JoinTripScreen({ navigation, route }: RootScreenProps<'JoinTrip'>) {
  useScreenTips('joinTrip');
  const { colors, type } = useTheme();
  const [code, setCode] = useState(route.params?.code ?? '');
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mode = useDataStore((s) => s.mode);
  const setCurrent = useSettingsStore((s) => s.setCurrentTrip);

  const submit = async () => {
    setError(null);
    const err = Validator.inviteCode(code);
    if (err) {
      setShowErrors(true);
      haptic.warn();
      return;
    }
    setBusy(true);
    try {
      const tripId = await joinTrip(code);
      void publishNeedsToTrip(tripId);
      setCurrent(tripId);
      haptic.success();
      toast('You’re in! Say hi in the Feed.', { tone: 'success' });
      navigation.replace('TripOverview', { tripId });
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title="Join a trip" onClose={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <Text style={[type.body, { color: colors.subtle, marginTop: 8, marginBottom: 20 }]}>
            Ask your organizer for the 6-character code on their trip page. Letters O and I and digits 0 and 1 are never used, so there’s nothing to mix up.
          </Text>
          <TourTarget id="joinTrip.code">
          <ValidatedInput
            label="Invite code"
            icon="key-outline"
            value={code}
            onChangeText={(t) => setCode(t.toUpperCase())}
            validator={Validator.inviteCode}
            showErrors={showErrors}
            placeholder="ABC-234"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={8}
            autoFocus
            returnKeyType="go"
            onSubmitEditing={submit}
            hint={code.length >= 6 ? `Looks like ${formatInviteCode(code.replace(/[\s-]/g, '').toUpperCase())}` : undefined}
          />
          </TourTarget>
          {error ? <InlineError message={error} /> : null}
          {mode === 'demo' ? (
            <InlineError tone="info" message="Demo mode: codes work for trips on this phone. Sign in as another traveler (Profile → Sign out) and join a trip you created to see multi-user collaboration." />
          ) : null}
        </ScrollView>
        <CtaBar>
          <TourTarget id="joinTrip.submit">
            <PrimaryButton label="Join trip" icon="enter-outline" busy={busy} onPress={submit} />
          </TourTarget>
        </CtaBar>
      </SafeAreaView>
    </View>
  );
}
