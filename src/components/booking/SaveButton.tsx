import type { StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';
import { PressableScale } from '../PressableScale';

/**
 * The heart that saves a stay or flight to the Saved tab. Filled when saved (shape, not colour,
 * tells the two states apart), and a full touch target even though it is drawn small.
 */
export function SaveButton({ saved, name, onPress, style }: { saved: boolean; name: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors, highContrast, touch } = useTheme();
  const size = 40;
  const slop = Math.max(0, (touch - size) / 2);
  return (
    <PressableScale
      onPress={onPress}
      feedback="select"
      scaleTo={0.9}
      hitSlop={slop}
      accessibilityRole="button"
      accessibilityLabel={saved ? `Remove ${name} from saved` : `Save ${name}`}
      accessibilityState={{ selected: saved }}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surface,
          borderWidth: highContrast ? 1.5 : 1,
          borderColor: highContrast ? colors.outline : colors.border,
        },
        style,
      ]}
    >
      <Ionicons name={saved ? 'heart' : 'heart-outline'} size={20} color={colors.text} />
    </PressableScale>
  );
}
