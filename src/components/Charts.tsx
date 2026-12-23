import { Text, View } from 'react-native';

import { formatCents } from '@/logic/money';
import { barChartGeometry, safeCents } from '@/logic/spending';
import { useTheme } from '@/theme/theme';

/**
 * Lightweight charts for Budgeting. The chart carries a full text summary for screen readers,
 * and colour is never the only cue (bars that go over the zone also get a ▲ marker).
 *
 * Robustness: all sizes come from the pure geometry helpers in `logic/spending`, which only ever
 * return finite numbers — an empty trip, a zero total or a corrupt expense can't hand the native
 * drawing layer a NaN. The bar chart is plain Views (no SVG), so there is very little to go wrong.
 */

export interface Bar {
  key: string;
  label: string;
  value: number;
  highlight?: boolean;
}

const DASHES = Array.from({ length: 28 }, (_, i) => i);

/** Daily bars against an optional limit line (the comfort zone). */
export function SpendBars({ bars, limit, height = 140, hideValues = false }: { bars: Bar[]; limit: number | null; height?: number; /** Leave the amounts out of what a screen reader says. */ hideValues?: boolean }) {
  const { colors, type } = useTheme();
  const chartH = Math.max(40, height - 22);
  // The "Before" bar (deposits paid ahead of the trip) is never judged against a daily limit.
  const geo = barChartGeometry(bars, limit, ['before']);
  const cap = geo.limitFraction != null && limit != null ? limit : null;
  const summary = bars.map((b, i) => `${b.label}${hideValues ? '' : ` ${formatCents(safeCents(b.value), { whole: true })}`}${geo.bars[i]?.over ? ' over the zone' : ''}`).join(', ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Your spending per day: ${summary || 'nothing yet'}.${cap != null && !hideValues ? ` Comfort zone ${formatCents(cap, { whole: true })} a day.` : ''}`}>
      <View style={{ height: chartH }}>
        {geo.limitFraction != null ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.round(geo.limitFraction * chartH), height: 2, flexDirection: 'row', overflow: 'hidden' }}>
            {DASHES.map((i) => (
              <View key={i} style={{ flex: 1, height: 2, marginRight: 4, borderRadius: 1, backgroundColor: colors.success }} />
            ))}
          </View>
        ) : null}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          {bars.map((b, i) => {
            const g = geo.bars[i];
            const value = safeCents(b.value);
            const h = Math.max(value > 0 ? 4 : 2, Math.round((g?.fraction ?? 0) * chartH));
            const fill = value === 0 ? colors.surfaceRaised : g?.over ? colors.warning : b.highlight ? colors.accent : colors.success;
            return (
              <View key={b.key} style={{ flex: 1, alignItems: 'center' }}>
                {g?.over ? <Text style={{ color: colors.warning, fontSize: 12, marginBottom: 2 }}>▲</Text> : null}
                <View style={{ width: '76%', height: h, borderRadius: Math.min(6, h / 2), backgroundColor: fill }} />
              </View>
            );
          })}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {bars.map((b) => (
          <Text key={b.key} style={[type.micro, { flex: 1, textAlign: 'center', color: b.highlight ? colors.text : colors.subtle }]} numberOfLines={1}>
            {b.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
