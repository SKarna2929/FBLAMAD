import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { formatCents } from '@/logic/money';
import { barChartGeometry, donutGeometry, ratio, safeCents } from '@/logic/spending';
import { useTheme } from '@/theme/theme';

/**
 * Lightweight charts for Budgeting. Every chart carries a full text summary for screen readers,
 * and colour is never the only cue (bars that go over the zone also get a ▲ marker).
 *
 * Robustness: all sizes come from the pure geometry helpers in `logic/spending`, which only ever
 * return finite numbers — an empty trip, a zero total or a corrupt expense can't hand the native
 * drawing layer a NaN. The bar chart is plain Views (no SVG), so there is very little to go wrong.
 */

export interface DonutSlice {
  key: string;
  value: number;
  color: string;
  label: string;
}

export function DonutChart({ slices, size = 150, thickness = 18, center, centerSub }: { slices: DonutSlice[]; size?: number; thickness?: number; center: string; centerSub?: string }) {
  const { colors, type } = useTheme();
  const r = Math.max(1, (size - thickness) / 2);
  const c = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + safeCents(x.value), 0);
  const arcs = donutGeometry(slices, c);
  const colorOf = new Map(slices.map((s) => [s.key, s.color]));
  const summary = slices
    .filter((s) => safeCents(s.value) > 0)
    .map((s) => `${s.label} ${Math.round(ratio(safeCents(s.value), total) * 100)} percent`)
    .join(', ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Spending by category: ${summary || 'nothing yet'}.`} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceRaised} strokeWidth={thickness} fill="none" />
        {arcs.map((a) => (
          <Circle
            key={a.key}
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={colorOf.get(a.key) ?? colors.subtle}
            strokeWidth={thickness}
            fill="none"
            strokeDasharray={`${a.length} ${Math.max(0, c - a.length)}`}
            strokeDashoffset={-a.offset}
            strokeLinecap="butt"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ))}
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[type.h2, { color: colors.text }]}>{center}</Text>
        {centerSub ? <Text style={[type.caption, { color: colors.subtle }]}>{centerSub}</Text> : null}
      </View>
    </View>
  );
}

export interface Bar {
  key: string;
  label: string;
  value: number;
  highlight?: boolean;
}

const DASHES = Array.from({ length: 28 }, (_, i) => i);

/** Daily bars against an optional limit line (the comfort zone). */
export function SpendBars({ bars, limit, height = 140 }: { bars: Bar[]; limit: number | null; height?: number }) {
  const { colors, type } = useTheme();
  const chartH = Math.max(40, height - 22);
  // The "Before" bar (deposits paid ahead of the trip) is never judged against a daily limit.
  const geo = barChartGeometry(bars, limit, ['before']);
  const cap = geo.limitFraction != null && limit != null ? limit : null;
  const summary = bars.map((b, i) => `${b.label} ${formatCents(safeCents(b.value), { whole: true })}${geo.bars[i]?.over ? ' over the zone' : ''}`).join(', ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Your spending per day: ${summary || 'nothing yet'}.${cap != null ? ` Comfort zone ${formatCents(cap, { whole: true })} a day.` : ''}`}>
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
