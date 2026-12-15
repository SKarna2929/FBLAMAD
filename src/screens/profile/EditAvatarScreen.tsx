import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmbientBackground } from '@/components/AmbientBackground';
import { AvatarBuilder } from '@/components/AvatarBuilder';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { avatarKey, DEFAULT_AVATAR } from '@/logic/avatar';
import type { AvatarConfig } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { refreshMyMemberships } from '@/services/tripService';
import { useProfileStore } from '@/stores/profileStore';
import { useTheme } from '@/theme/theme';

export default function EditAvatarScreen({ navigation }: RootScreenProps<'EditAvatar'>) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const saved = useProfileStore((s) => s.profile?.avatar ?? DEFAULT_AVATAR);
  const update = useProfileStore((s) => s.update);
  const [draft, setDraft] = useState<AvatarConfig>(saved);
  const [busy, setBusy] = useState(false);
  const changed = avatarKey(draft) !== avatarKey(saved);

  const save = async () => {
    setBusy(true);
    await update({ avatar: draft });
    try {
      refreshMyMemberships();
    } catch {
      // no data session yet
    }
    haptic.success();
    navigation.goBack();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="top" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title="Avatar studio" onClose={() => navigation.goBack()} />
        <AvatarBuilder
          value={draft}
          onChange={setDraft}
          stageSize={Math.round(Math.max(140, Math.min(200, height * 0.22)))}
          footer={
            <CtaBar>
              <PrimaryButton
                label={changed ? 'Save my look' : 'No changes yet'}
                icon="checkmark"
                busy={busy}
                disabled={!changed}
                onPress={save}
              />
            </CtaBar>
          }
        />
      </SafeAreaView>
    </View>
  );
}
