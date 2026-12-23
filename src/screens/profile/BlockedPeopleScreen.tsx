import { Text } from 'react-native';
import Animated from 'react-native-reanimated';

import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ListRow } from '@/components/ListRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { useCollection } from '@/data/hooks';
import { paths } from '@/data/paths';
import type { BlockedPerson } from '@/models';
import { unblockPerson } from '@/services/safetyService';
import { toast } from '@/stores/toastStore';
import { riseIn, smoothLayout } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { useMyUid } from '@/viewmodels/useTrips';

/** Everyone I've blocked, with a way back. */
export default function BlockedPeopleScreen() {
  const { colors, type } = useTheme();
  const uid = useMyUid();
  const blocked = useCollection<BlockedPerson>(uid ? paths.blocks(uid) : null);
  return (
    <Screen>
      <TopBar title="Blocked people" />
      {blocked.length === 0 ? (
        <EmptyState icon="shield-checkmark-outline" title="Nobody blocked" message="To block someone, press and hold their message or Story Board post, or tap the three dots on their story." />
      ) : (
        <>
          <Text style={[type.body, { color: colors.subtle, marginBottom: 16 }]}>You don’t see their messages or posts. They aren’t told.</Text>
          <Card padded={false}>
            {blocked.map((b, i) => (
              <Animated.View key={b.id} entering={riseIn(i * 50)} layout={smoothLayout}>
              <ListRow
                icon="person-outline"
                label={b.displayName || 'Traveler'}
                right={
                  <PrimaryButton
                    label="Unblock"
                    size="md"
                    variant="secondary"
                    accessibilityHint={`Shows messages and posts from ${b.displayName || 'this traveler'} again`}
                    onPress={() => {
                      unblockPerson(b.id);
                      toast(`${b.displayName || 'Traveler'} is unblocked.`);
                    }}
                  />
                }
              />
              </Animated.View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
