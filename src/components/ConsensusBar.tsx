import { Text, View } from 'react-native';

import type { ConsensusResult } from '@/logic/consensus';
import { useTheme } from '@/theme/theme';

/** Stacked must / yes / no bar WITH the numbers — totals only, never who voted what. */
export function ConsensusBar({ result }: { result: ConsensusResult }) {
  const { colors, type } = useTheme();
  const total = Math.max(result.denominator, 1);
  const seg = (n: number, color: string) => (n > 0 ? <View style={{ flex: n, backgroundColor: color }} /> : null);
  const waiting = Math.max(0, result.denominator - result.responded);
  return (
    <View accessible accessibilityLabel={`${result.must} must-do, ${result.yes} yes, ${result.no} no, ${waiting} not yet swiped. Needs ${result.needed}.`}>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.surfaceSunken }}>
        {seg(result.must, colors.accent)}
        {seg(result.yes, colors.success)}
        {seg(result.no, colors.danger)}
        {seg(Math.max(0, total - result.must - result.yes - result.no), 'transparent')}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 8, gap: 12, flexWrap: 'wrap' }}>
        <Text style={[type.caption, { color: colors.text }]}>★ {result.must} must</Text>
        <Text style={[type.caption, { color: colors.text }]}>✓ {result.yes} yes</Text>
        <Text style={[type.caption, { color: colors.text }]}>✕ {result.no} no</Text>
        {waiting > 0 ? <Text style={[type.caption, { color: colors.subtle }]}>… {waiting} waiting</Text> : null}
        <Text style={[type.caption, { color: colors.subtle }]}>needs {result.needed}</Text>
      </View>
    </View>
  );
}
