import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { DURATION, smooth } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

interface Props {
  step: number; // 0-based
  total: number;
  /** Spoken as "Step 2 of 4: Name". */
  labels?: string[];
}

/** Segmented progress for the sign-up quest; the active segment stretches like a pill. */
export function StepProgress({ step, total, labels }: Props) {
  const label = `Step ${step + 1} of ${total}${labels?.[step] ? `: ${labels[step]}` : ''}`;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 1, max: total, now: step + 1 }}
      style={styles.row}
    >
      {Array.from({ length: total }, (_, i) => (
        <Segment key={i} state={i < step ? 'done' : i === step ? 'active' : 'todo'} />
      ))}
    </View>
  );
}

function Segment({ state }: { state: 'done' | 'active' | 'todo' }) {
  const { colors } = useTheme();
  const grow = useSharedValue(state === 'active' ? 1 : 0);

  useEffect(() => {
    grow.value = withTiming(state === 'active' ? 1 : 0, smooth(DURATION.slow));
  }, [state, grow]);

  const style = useAnimatedStyle(() => ({ flexGrow: 1 + grow.value * 1.6 }));
  const on = colors.accent;

  return (
    <Animated.View
      style={[
        styles.seg,
        { backgroundColor: state === 'todo' ? colors.border : on, opacity: state === 'done' ? 0.55 : 1 },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flex: 1 },
  seg: { height: 6, borderRadius: 3, flexBasis: 0 },
});
