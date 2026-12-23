import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Card } from '@/components/Card';
import { PressableScale } from '@/components/PressableScale';
import { useCountUp } from '@/components/useCountUp';
import { SPEND_CATEGORIES } from '@/logic/spending';
import { NEAR_LIMIT, TripCardId, TripCardView } from '@/logic/tripCards';
import { SMOOTH } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { useAmounts } from './amounts';
import { CATEGORY_ICONS } from './categoryIcons';

const TITLES: Record<TripCardId, string> = { mine: 'Your share so far', crew: 'The crew has spent', paid: 'You’ve paid so far' };

interface Props {
  id: TripCardId;
  view: TripCardView;
  /** Where the trip is: "3 days to go". */
  clock: string;
  /** The line under the total on the crew and paid cards. */
  note: string;
  onSetLimit: () => void;
  onToggleHidden: () => void;
  /** The eye shows what the setting is, even while a held card is letting amounts through. */
  amountsOff: boolean;
}

/** The front card's total, how it sits against my limit, and where it went. */
export function SpentPanel({ id, view, clock, note, onSetLimit, onToggleHidden, amountsOff }: Props) {
  const { colors, type, touch } = useTheme();
  const { money, spoken } = useAmounts();
  const shown = useCountUp(view.spent);
  const shownLimit = useCountUp(view.limit ?? 0);
  const { left, over, used, limit } = view;
  const near = !over && used >= NEAR_LIMIT;
  const tone = over ? colors.danger : near ? colors.warning : colors.text;

  return (
    <Card style={styles.panel}>
      <View style={styles.row}>
        <Text style={[type.label, { color: colors.subtle, flex: 1 }]}>{TITLES[id]}</Text>
        <PressableScale
          onPress={onToggleHidden}
          feedback="select"
          accessibilityRole="switch"
          accessibilityLabel="Hide amounts"
          accessibilityState={{ checked: amountsOff }}
          aria-checked={amountsOff}
          style={[styles.eye, { width: touch, height: touch }]}
        >
          <Ionicons name={amountsOff ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.subtle} />
        </PressableScale>
      </View>
      <View style={styles.totals}>
        <Text accessibilityLabel={`${TITLES[id]}: ${spoken(view.spent)}`} style={[type.hero, { color: colors.text }]}>
          {money(shown)}
        </Text>
        {limit != null ? (
          <View accessible accessibilityLabel={`Your limit: ${spoken(limit)}`} style={styles.limit}>
            <Text style={[type.caption, { color: colors.subtle }]}>Limit</Text>
            <Text style={[type.h3, { color: colors.text }]}>{money(Math.round(shownLimit / 100) * 100, { whole: true })}</Text>
          </View>
        ) : null}
      </View>

      {id === 'mine' ? (
        limit != null ? (
          <>
            <Meter value={used} color={over ? colors.danger : near ? colors.warning : colors.primary} />
            <View style={[styles.row, { marginTop: 12 }]}>
              {over || near ? <Ionicons name="alert-circle" size={16} color={tone} style={{ marginRight: 8 }} /> : null}
              <Text style={[type.label, { color: tone, flex: 1 }]}>
                {over ? `${money(-(left ?? 0))} over your limit` : `${money(left ?? 0)} left`}
                <Text style={{ color: colors.subtle }}> · {clock}</Text>
              </Text>
            </View>
          </>
        ) : (
          <PressableScale onPress={onSetLimit} scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Set a private limit for this trip" style={[styles.nudge, { backgroundColor: colors.surfaceRaised, minHeight: touch }]}>
            <Text style={[type.label, { color: colors.text, flex: 1 }]}>Set a limit and watch it count down</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.text} />
          </PressableScale>
        )
      ) : (
        <Text style={[type.label, { color: colors.subtle, marginTop: 4 }]}>{note}</Text>
      )}

      <View style={[styles.rule, { backgroundColor: colors.border }]} />
      <Categories view={view} />
    </Card>
  );
}

function Meter({ value, color }: { value: number; color: string }) {
  const { colors } = useTheme();
  const calm = useCalmMotion();
  const fill = useSharedValue(calm ? value : 0);
  useEffect(() => {
    fill.value = withTiming(value, { duration: calm ? 0 : 700, easing: SMOOTH });
  }, [fill, value, calm]);
  const style = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Limit used" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={[styles.meter, { backgroundColor: colors.surfaceSunken }]}>
      <Animated.View style={[styles.meterFill, { backgroundColor: color }, style]} />
    </View>
  );
}

function Categories({ view }: { view: TripCardView }) {
  const { colors, type } = useTheme();
  const { money, spoken } = useAmounts();
  if (view.categories.length === 0) return <Text style={[type.body, { color: colors.subtle }]}>Nothing here yet. Tap + to add an expense.</Text>;
  return (
    <>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden aria-hidden style={styles.segments}>
        {view.categories.map((c) => (
          <Segment key={c.category} share={c.share} color={SPEND_CATEGORIES[c.category].color} />
        ))}
      </View>
      {view.categories.map((c) => {
        const info = SPEND_CATEGORIES[c.category];
        const percent = `${Math.round(c.share * 100)}%`;
        return (
          <View key={c.category} accessible accessibilityLabel={`${info.label}: ${spoken(c.cents)}, ${percent}`} style={styles.category}>
            <View style={[styles.icon, { borderColor: colors.border }]}>
              <Ionicons name={CATEGORY_ICONS[c.category]} size={18} color={colors.text} />
            </View>
            <View style={[styles.dot, { backgroundColor: info.color }]} />
            <Text style={[type.label, { color: colors.text, flex: 1, marginRight: 8 }]}>{info.label}</Text>
            <Text style={[type.label, { color: colors.text }]}>{money(c.cents)}</Text>
            <Text style={[type.caption, styles.percent, { color: colors.subtle }]}>{percent}</Text>
          </View>
        );
      })}
    </>
  );
}

function Segment({ share, color }: { share: number; color: string }) {
  const calm = useCalmMotion();
  const grow = useSharedValue(calm ? share : 0);
  useEffect(() => {
    grow.value = withTiming(share, { duration: calm ? 0 : 700, easing: SMOOTH });
  }, [grow, share, calm]);
  // The floor keeps a 1 % category visible as a sliver.
  const style = useAnimatedStyle(() => ({ flexGrow: Math.max(0.012, grow.value) }));
  return <Animated.View style={[styles.segment, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  panel: { marginTop: 24, borderRadius: 24 },
  row: { flexDirection: 'row', alignItems: 'center' },
  eye: { alignItems: 'center', justifyContent: 'center', marginVertical: -12, marginRight: -12 },
  totals: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 16, marginTop: 4 },
  limit: { alignItems: 'flex-end', marginBottom: 6, marginLeft: 'auto' },
  meter: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 16 },
  meterFill: { height: 6, borderRadius: 3 },
  nudge: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingHorizontal: 16, marginTop: 12 },
  rule: { height: 1, marginVertical: 20 },
  segments: { flexDirection: 'row', gap: 3, marginBottom: 8 },
  segment: { height: 10, borderRadius: 3, flexBasis: 0 },
  category: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  icon: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, marginLeft: 12, marginRight: 8 },
  percent: { minWidth: 42, textAlign: 'right' },
});
