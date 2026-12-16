import { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { AmbientBackground } from '@/components/AmbientBackground';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { VibePicker } from '@/components/VibePicker';
import { VIBES } from '@/logic/vibes';
import type { TravelPace, TravelVibeId } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { Validator } from '@/services/validator';
import { useProfileStore } from '@/stores/profileStore';
import { useTheme } from '@/theme/theme';

const VIBE_IDS = VIBES.map((v) => v.id);

export default function EditVibesScreen({ navigation }: RootScreenProps<'EditVibes'>) {
  useScreenTips('editVibes');
  const { colors, type } = useTheme();
  const profile = useProfileStore((s) => s.profile);
  const update = useProfileStore((s) => s.update);
  const [vibes, setVibes] = useState<TravelVibeId[]>(profile?.vibes ?? []);
  const [pace, setPace] = useState<TravelPace>(profile?.pace ?? 'balanced');
  const [showError, setShowError] = useState(false);
  const error = Validator.vibes(vibes, VIBE_IDS);

  const save = async () => {
    if (error) {
      setShowError(true);
      haptic.warn();
      return;
    }
    await update({ vibes, pace });
    haptic.success();
    navigation.goBack();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="top" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title="Travel vibe" onClose={() => navigation.goBack()} />
        <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
          <Text style={[type.body, { color: colors.subtle, marginTop: 8, marginBottom: 16 }]}>
            Your vibes seed the activities you’ll swipe on, and your pace helps the crew balance busy and chill days.
          </Text>
          {showError && error ? <InlineError message={error} /> : null}
          <TourTarget id="editVibes.list">
            <VibePicker vibes={vibes} onChangeVibes={setVibes} pace={pace} onChangePace={setPace} />
          </TourTarget>
        </TourScrollView>
        <CtaBar>
          <TourTarget id="editVibes.save">
            <PrimaryButton label="Save vibes" icon="checkmark" onPress={save} />
          </TourTarget>
        </CtaBar>
      </SafeAreaView>
    </View>
  );
}
