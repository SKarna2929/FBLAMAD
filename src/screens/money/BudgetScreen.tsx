import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated from 'react-native-reanimated';

import { Card } from '@/components/Card';
import { DonutChart, SpendBars } from '@/components/Charts';
import { Dashes } from '@/components/Dashes';
import { PressableScale } from '@/components/PressableScale';
import { SafeSection } from '@/components/SafeSection';
import { Screen, SectionTitle } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { BandButton, NoTripState, TripBand } from '@/components/TripSwitcher';
import { useNow } from '@/data/hooks';
import { TIERS } from '@/logic/comfortZone';
import { addDays, daysInRange, formatDay, isoFromEpoch, weekday } from '@/logic/dates';
import { formatCents } from '@/logic/money';
import { netBalances, settleUp } from '@/logic/settleUp';
import { byCategory, byDay, categorize, groupByDay, safeCents, shareOf, SPEND_CATEGORIES, summarize } from '@/logic/spending';
import type { Expense } from '@/models';
import type { RootStackParamList } from '@/navigation/types';
import { getMyCap } from '@/services/moneyService';
import { riseIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { nameOf, TripData, useTripData } from '@/viewmodels/useTripData';
import { useCurrentTrip } from '@/viewmodels/useTrips';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Budgeting — a deep header band naming the trip, then the money at a glance: a row of total
 * tiles, the four money actions, what you owe, how each day sits against the group's comfort
 * zone, where the money went, and every expense as its own ticket.
 */
export default function BudgetScreen() {
  const navigation = useNavigation<Nav>();
  const current = useCurrentTrip();
  const data = useTripData(current?.trip.id ?? null);
  const [cap, setCap] = useState<number | null>(null);
  const tripId = data?.trip.id ?? null;

  // Re-read the private cap whenever the tab gains focus or the trip changes — keyed on the trip
  // id (a string), not on `data`, so ordinary data updates don't re-run it. A failed or late read
  // is ignored: the cap simply stays unknown.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!tripId) return undefined;
      void (async () => {
        try {
          const c = await getMyCap(tripId);
          const cents = c ? safeCents(c.dailyCapCents) : 0;
          if (alive) setCap(cents > 0 ? cents : null);
        } catch {
          if (alive) setCap(null);
        }
      })();
      return () => {
        alive = false;
      };
    }, [tripId]),
  );

  return (
    <Screen tabInset edges={[]}>
      <TripBand
        title="Budgeting"
        current={current}
        right={data ? <BandButton icon="add" accessibilityLabel="Add an expense" onPress={() => navigation.navigate('AddExpense', { tripId: data.trip.id })} /> : undefined}
      />
      {!current || !data ? (
        <NoTripState what="your trip budget" />
      ) : (
        <>
          <SafeSection name="Your summary" resetKey={data.trip.id}>
            <Totals data={data} cap={cap} />
          </SafeSection>
          <QuickActions data={data} />
          <SafeSection name="Your balance" resetKey={data.trip.id}>
            <BalanceCard data={data} />
          </SafeSection>
          <SafeSection name="Spending by day" resetKey={data.trip.id}>
            <DailySpend data={data} cap={cap} />
          </SafeSection>
          <SafeSection name="Where it went" resetKey={data.trip.id}>
            <Categories data={data} />
          </SafeSection>
          <SafeSection name="Transactions" resetKey={data.trip.id}>
            <Transactions data={data} />
          </SafeSection>
        </>
      )}
    </Screen>
  );
}

/* ───────────────────────────── Totals ───────────────────────────── */

/** The trip's money in four tiles. Your own share leads, as the solid brand tile. */
function Totals({ data, cap }: { data: TripData; cap: number | null }) {
  const navigation = useNavigation<Nav>();
  const { colors, type, spacing } = useTheme();
  const s = summarize(data.expenses, data.payments, data.memberUids, data.uid);
  const zone = data.comfort && data.comfort.publishedCount > 0 ? (TIERS[data.comfort.minTier] ?? null) : null;
  return (
    <Animated.View entering={riseIn()}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.screen, marginVertical: -12 }} contentContainerStyle={{ paddingHorizontal: spacing.screen, paddingVertical: 12, gap: 8 }}>
        <TotalTile icon="wallet" label="Your share" hint="So far" value={formatCents(s.myShare)} lead />
        <TotalTile icon="people" label="Group total" hint="Everyone" value={formatCents(s.groupTotal, { whole: true })} />
        <TotalTile icon="card" label="You paid" hint="Up front" value={formatCents(s.iPaid, { whole: true })} />
        <TotalTile icon="receipt" label="Expenses" hint="Logged" value={String(data.expenses.length)} />
      </ScrollView>
      <View style={styles.limits}>
        <View accessible accessibilityLabel={zone ? `Comfort zone ${zone.label}` : 'Comfort zone not set yet'} style={[styles.pill, { backgroundColor: colors.successSoft }]}>
          <View style={[styles.dot, { backgroundColor: colors.success }]} />
          <Text style={[type.caption, { color: colors.text }]}>{zone ? `Comfort zone ${zone.symbol} · ${zone.label}` : 'Comfort zone not set yet'}</Text>
        </View>
        <PressableScale
          onPress={() => navigation.navigate('BudgetCap', { tripId: data.trip.id })}
          scaleTo={0.95}
          feedback="select"
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={cap != null ? `Your private cap is ${formatCents(cap, { whole: true })} a day. Change it.` : 'Set your private daily cap'}
          style={[styles.pill, { backgroundColor: colors.accentSoft }]}
        >
          <Ionicons name="lock-closed" size={12} color={colors.accentText} style={{ marginRight: 8 }} />
          <Text style={[type.caption, { color: colors.accentText }]}>{cap != null ? `My cap ${formatCents(cap, { whole: true })}/day` : 'Set your cap'}</Text>
        </PressableScale>
      </View>
    </Animated.View>
  );
}

function TotalTile({ icon, label, hint, value, lead = false }: { icon: keyof typeof Ionicons.glyphMap; label: string; hint: string; value: string; lead?: boolean }) {
  const { colors, type, isDark, highContrast, shadows, textScale } = useTheme();
  const fg = lead ? colors.onPrimary : colors.text;
  const soft = lead ? 'rgba(255,255,255,0.82)' : colors.subtle;
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${hint.toLowerCase()}: ${value}`}
      style={[
        styles.total,
        // Tiles grow with the text size, so amounts are never cut short.
        { minWidth: Math.round(144 * textScale) },
        {
          backgroundColor: lead ? colors.primary : colors.surface,
          borderColor: highContrast ? colors.outline : lead ? 'transparent' : colors.glassBorder,
          boxShadow: lead ? shadows.glow : isDark ? undefined : shadows.soft,
        },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name={icon} size={16} color={lead ? colors.onPrimary : colors.accentText} style={{ marginRight: 8 }} />
        <Text style={[type.label, { color: fg, flexShrink: 1 }]}>
          {label}
        </Text>
      </View>
      <Text style={[type.caption, { color: soft, marginTop: 12 }]}>{hint}</Text>
      <Text style={[type.h2, { color: fg, marginTop: 2 }]}>
        {value}
      </Text>
    </View>
  );
}

function QuickActions({ data }: { data: TripData }) {
  const navigation = useNavigation<Nav>();
  const { colors, type, isDark, highContrast, shadows } = useTheme();
  const actions: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }[] = [
    { icon: 'add', label: 'Add', onPress: () => navigation.navigate('AddExpense', { tripId: data.trip.id }) },
    { icon: 'qr-code', label: 'Scan bill', onPress: () => navigation.navigate('ScanReceipt', { tripId: data.trip.id }) },
    { icon: 'swap-horizontal', label: 'Settle up', onPress: () => navigation.navigate('SettleUp', { tripId: data.trip.id }) },
    { icon: 'lock-closed', label: 'My cap', onPress: () => navigation.navigate('BudgetCap', { tripId: data.trip.id }) },
  ];
  return (
    <View style={[styles.actions, { backgroundColor: colors.surface, borderColor: highContrast ? colors.outline : colors.glassBorder, boxShadow: isDark ? undefined : shadows.soft }]}>
      {actions.map((a) => (
        <PressableScale key={a.label} onPress={a.onPress} scaleTo={0.92} accessibilityRole="button" accessibilityLabel={a.label} style={styles.action}>
          <View style={[styles.actionIcon, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name={a.icon} size={20} color={colors.accentText} />
          </View>
          <Text style={[type.caption, { color: colors.text, marginTop: 8 }]} numberOfLines={1}>
            {a.label}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

function BalanceCard({ data }: { data: TripData }) {
  const navigation = useNavigation<Nav>();
  const { colors, type, isDark, highContrast, shadows } = useTheme();
  const rawNet = netBalances(data.expenses, data.payments, data.memberUids)[data.uid] ?? 0;
  const net = Number.isFinite(rawNet) ? rawNet : 0;
  const transfers = settleUp(netBalances(data.expenses, data.payments, data.memberUids));
  const tone = net > 0 ? colors.success : net < 0 ? colors.warning : colors.subtle;
  return (
    <PressableScale
      onPress={() => navigation.navigate('SettleUp', { tripId: data.trip.id })}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${net > 0 ? `You're owed ${formatCents(net)}` : net < 0 ? `You owe ${formatCents(-net)}` : 'All square'}. ${transfers.length} payments to settle the trip. Open Settle up.`}
      style={[styles.ticket, { marginTop: 12, backgroundColor: colors.surface, borderColor: highContrast ? colors.outline : colors.glassBorder, boxShadow: isDark ? undefined : shadows.soft }]}
    >
      <View style={styles.row}>
        <View style={[styles.balanceIcon, { backgroundColor: net > 0 ? colors.successSoft : net < 0 ? colors.warningSoft : colors.surfaceRaised }]}>
          <Ionicons name={net > 0 ? 'arrow-down' : net < 0 ? 'arrow-up' : 'checkmark'} size={20} color={tone} />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[type.caption, { color: colors.subtle }]}>{net > 0 ? 'You’re owed' : net < 0 ? 'You owe' : 'Balance'}</Text>
          <Text style={[type.h2, { color: tone, marginTop: 2 }]}>{net === 0 ? 'All square' : formatCents(Math.abs(net))}</Text>
        </View>
      </View>
      <Dashes color={colors.border} style={{ marginTop: 16 }} />
      <View style={[styles.row, { marginTop: 12 }]}>
        <Text style={[type.caption, { color: colors.subtle, flex: 1 }]}>
          {transfers.length} {transfers.length === 1 ? 'payment' : 'payments'} to settle the trip
        </Text>
        <Text style={[type.label, { color: colors.accentText }]}>Settle up</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.accentText} style={{ marginLeft: 4 }} />
      </View>
    </PressableScale>
  );
}

/* ───────────────────────────── Charts ───────────────────────────── */

function DailySpend({ data, cap }: { data: TripData; cap: number | null }) {
  const { colors, type } = useTheme();
  const today = isoFromEpoch(useNow(60_000));
  const zoneMax = data.comfort && data.comfort.publishedCount > 0 ? (TIERS[data.comfort.minTier]?.maxCents ?? null) : null;
  const limit = cap != null && zoneMax != null ? Math.min(cap, zoneMax) : (cap ?? zoneMax);
  const allDays = daysInRange(data.trip.startDate, data.trip.endDate);
  // Show at most 7 days, centred on today when the trip is under way.
  const startIdx = Math.max(0, Math.min(allDays.length - 7, allDays.indexOf(today) - 3));
  const days = allDays.length <= 7 ? allDays : allDays.slice(startIdx < 0 ? 0 : startIdx, (startIdx < 0 ? 0 : startIdx) + 7);
  const before = data.expenses.filter((e) => e.day && e.day < data.trip.startDate).reduce((s, e) => s + shareOf(e, data.uid), 0);
  // Deposits and tickets bought before the trip get their own "Before" bar.
  const series = [...(before > 0 ? [{ day: 'before', cents: before }] : []), ...byDay(data.expenses, data.uid, days)];
  const dayCount = series.filter((d) => d.cents > 0 && d.day !== 'before').length;
  const avg = dayCount ? Math.round(series.filter((d) => d.day !== 'before').reduce((s, d) => s + d.cents, 0) / dayCount) : 0;
  return (
    <>
      <SectionTitle title="Spending by day" />
      <Card style={styles.panel}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 }}>
          <View>
            <Text style={[type.caption, { color: colors.subtle }]}>{dayCount === 0 && before > 0 ? 'Paid before the trip' : 'Daily average'}</Text>
            <Text style={[type.h2, { color: colors.text, marginTop: 2 }]}>{formatCents(dayCount === 0 && before > 0 ? before : avg, { whole: true })}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[type.caption, { color: colors.subtle }]}>{cap != null ? 'Your daily limit' : 'Comfort zone'}</Text>
            <Text style={[type.h2, { color: colors.success, marginTop: 2 }]}>{limit != null ? formatCents(limit, { whole: true }) : '—'}</Text>
          </View>
        </View>
        <SpendBars bars={series.map((d) => ({ key: d.day, label: d.day === 'before' ? 'Before' : d.day === today ? 'Today' : weekday(d.day).slice(0, 3), value: d.cents, highlight: d.day === today }))} limit={limit} />
        <Text style={[type.caption, { color: colors.subtle, marginTop: 12 }]}>Green stays inside your limit · amber ▲ goes over · only you see your own limit</Text>
      </Card>
    </>
  );
}

function Categories({ data }: { data: TripData }) {
  const { colors, type } = useTheme();
  const [scope, setScope] = useState<'mine' | 'group'>('mine');
  const rows = useMemo(() => byCategory(data.expenses, scope === 'mine' ? data.uid : undefined), [data, scope]);
  const total = rows.reduce((s, r) => s + r.cents, 0);
  return (
    <>
      <SectionTitle title="Where it went" />
      <Card style={styles.panel}>
        <Segmented
          accessibilityLabel="Whose spending"
          value={scope}
          onChange={setScope}
          options={[
            { id: 'mine', label: 'My share' },
            { id: 'group', label: 'Whole group' },
          ]}
        />
        {rows.length === 0 ? (
          <Text style={[type.body, { color: colors.subtle, marginTop: 16 }]}>Nothing spent yet.</Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
            <DonutChart
              slices={rows.map((r) => ({ key: r.category, value: r.cents, color: SPEND_CATEGORIES[r.category].color, label: SPEND_CATEGORIES[r.category].label }))}
              center={formatCents(Math.round(total / 100) * 100, { whole: true })}
              centerSub={scope === 'mine' ? 'your share' : 'total'}
              size={140}
            />
            <View style={{ flex: 1, marginLeft: 16, gap: 12 }}>
              {rows.map((r) => (
                <View key={r.category} style={styles.row}>
                  <View style={[styles.legend, { backgroundColor: SPEND_CATEGORIES[r.category].color }]} />
                  <Text style={[type.bodySm, { color: colors.text, flex: 1, marginRight: 8 }]} numberOfLines={2}>
                    {SPEND_CATEGORIES[r.category].label}
                  </Text>
                  <Text style={[type.label, { color: colors.text }]}>{Math.round(r.share * 100)}%</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </Card>
    </>
  );
}

/* ───────────────────────────── Transactions ───────────────────────────── */

function dayLabel(day: string, today: string): string {
  if (day === 'undated') return 'Earlier';
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return `${weekday(day)}, ${formatDay(day)}`;
}

function Transactions({ data }: { data: TripData }) {
  const navigation = useNavigation<Nav>();
  const { colors, type } = useTheme();
  const today = isoFromEpoch(useNow(60_000));
  const groups = groupByDay(data.expenses);
  return (
    <>
      <SectionTitle title="Transactions" action={{ label: 'Scan a bill', onPress: () => navigation.navigate('ScanReceipt', { tripId: data.trip.id }) }} />
      {groups.length === 0 ? (
        <Card style={styles.panel}>
          <Text style={[type.body, { color: colors.subtle }]}>No expenses yet. Tap + to log one — leave it open and the crew can scan its QR to join.</Text>
        </Card>
      ) : (
        groups.map((g) => (
          <View key={g.day} style={{ marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4 }}>
              <Text style={[type.label, { color: colors.subtle }]}>{dayLabel(g.day, today)}</Text>
              <Text style={[type.label, { color: colors.subtle }]}>{formatCents(g.total, { whole: true })}</Text>
            </View>
            {g.items.map((e) => (
              <TxTicket key={e.id} e={e} data={data} onPress={() => navigation.navigate('ExpenseDetail', { tripId: data.trip.id, expenseId: e.id })} />
            ))}
          </View>
        ))
      )}
    </>
  );
}

/** One expense as a ticket: what and how much on top, who paid and your share under the tear line. */
function TxTicket({ e, data, onPress }: { e: Expense; data: TripData; onPress: () => void }) {
  const { colors, type, isDark, highContrast, shadows } = useTheme();
  const cat = SPEND_CATEGORIES[categorize(e)];
  const mine = shareOf(e, data.uid);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${e.description}, ${formatCents(e.amountCents)}, ${cat.label}, paid by ${nameOf(data, e.payerUid)}. Your share ${formatCents(mine)}.${e.open ? ' Open for joining.' : ''}`}
      style={[styles.ticket, { marginBottom: 8, backgroundColor: colors.surface, borderColor: highContrast ? colors.outline : colors.glassBorder, boxShadow: isDark ? undefined : shadows.soft }]}
    >
      <View style={styles.row}>
        <View style={[styles.txIcon, { backgroundColor: `${cat.color}26` }]}>
          <Text style={{ fontSize: 18 }}>{e.emoji || cat.emoji}</Text>
        </View>
        <Text style={[type.h3, { color: colors.text, flex: 1, marginHorizontal: 12 }]} numberOfLines={1}>
          {e.description}
        </Text>
        <Text style={[type.h3, { color: colors.text }]}>{formatCents(e.amountCents)}</Text>
      </View>
      <Dashes color={colors.border} style={{ marginTop: 12 }} />
      <View style={[styles.row, { marginTop: 12 }]}>
        <Text style={[type.caption, { color: colors.subtle, flex: 1, marginRight: 12 }]} numberOfLines={1}>
          {nameOf(data, e.payerUid)} paid • {cat.label}
        </Text>
        {e.open ? (
          <View style={styles.row}>
            <Ionicons name="qr-code" size={12} color={colors.accentText} style={{ marginRight: 4 }} />
            <Text style={[type.label, { color: colors.accentText }]}>Open to join</Text>
          </View>
        ) : (
          <Text style={[type.label, { color: colors.accentText }]}>Your share {formatCents(mine)}</Text>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  total: { padding: 12, borderRadius: 16, borderWidth: 1 },
  limits: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  pill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, minHeight: 44, borderRadius: 22 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  actions: { flexDirection: 'row', marginTop: 16, borderRadius: 20, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 4 },
  action: { flex: 1, alignItems: 'center', minHeight: 64, justifyContent: 'center' },
  actionIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ticket: { borderRadius: 20, borderWidth: 1, padding: 16 },
  panel: { borderRadius: 20 },
  balanceIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  legend: { width: 10, height: 10, borderRadius: 3, marginRight: 8 },
  txIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
