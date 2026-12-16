import { useEffect, useRef } from 'react';
import { AccessibilityInfo, LayoutChangeEvent, Platform, StyleSheet, Text, TextInstance, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { TipStep } from '@/logic/tour';
import { useTheme } from '@/theme/theme';

import { DEMO_HEIGHT, DEMOS } from './demos';

interface Props {
  step: TipStep;
  index: number;
  count: number;
  width: number;
  demoSize: 'full' | 'compact' | 'none';
  still: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  onSkipAll: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
}

/** The tip itself: a looping demo, a title, a line or two, and the ways forward and out. */
export function TipCard({ step, index, count, width, demoSize, still, onNext, onBack, onSkip, onSkipAll, onLayout }: Props) {
  const { colors, type, radii, shadows, spacing } = useTheme();
  const titleRef = useRef<TextInstance>(null);
  const Demo = DEMOS[step.demo];
  const last = index === count - 1;

  // Screen readers land on the new tip's title each time the tip changes.
  useEffect(() => {
    const node = titleRef.current;
    if (node && Platform.OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
  }, [step]);

  return (
    <View
      onLayout={onLayout}
      accessibilityViewIsModal
      style={[styles.card, { width, backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.card, boxShadow: shadows.float }]}
    >
      {demoSize !== 'none' ? (
        <View style={[styles.demo, { height: DEMO_HEIGHT[demoSize], backgroundColor: colors.surfaceRaised, borderRadius: radii.md }]}>
          {Demo ? <Demo playing still={still} size={demoSize} /> : null}
        </View>
      ) : null}

      <View style={[styles.row, { marginTop: demoSize === 'none' ? 0 : 16 }]}>
        <Text ref={titleRef} accessibilityRole="header" style={[type.h3, { color: colors.text, flex: 1 }]}>
          {step.title}
        </Text>
        <IconButton icon="close" size={40} accessibilityLabel="Skip these tips" onPress={onSkip} style={{ marginLeft: 8, marginTop: -6, marginRight: -6 }} />
      </View>
      <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>{step.body}</Text>

      <View style={[styles.row, { marginTop: 16, alignItems: 'center' }]}>
        <View style={styles.dots} accessible accessibilityLabel={`Tip ${index + 1} of ${count}`}>
          {Array.from({ length: count }, (_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i === index ? colors.text : colors.border, width: i === index ? 16 : 6 }]} />
          ))}
        </View>
        {index > 0 ? <PrimaryButton label="Back" variant="ghost" size="md" onPress={onBack} style={{ marginRight: 8 }} /> : null}
        <PrimaryButton label={last ? 'Got it' : 'Next'} size="md" onPress={onNext} />
      </View>

      <PressableScale onPress={onSkipAll} accessibilityRole="button" accessibilityLabel="Skip all tips" hitSlop={10} style={styles.skipAll}>
        <Text style={[type.caption, styles.underline, { color: colors.subtle }]}>Skip all tips</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute' },
  demo: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  dots: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { height: 6, borderRadius: 3 },
  skipAll: { alignSelf: 'center', marginTop: 12, minHeight: 24, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
