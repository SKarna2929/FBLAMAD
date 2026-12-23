import { ReactNode, useCallback, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { TourScrollContext, useTourScroll } from '@/components/tour/scrollHost';
import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Card } from '@/components/Card';
import { SpendBars } from '@/components/Charts';
import { Dashes } from '@/components/Dashes';
import { AmountsProvider, useAmounts } from '@/components/money/amounts';
import { BudgetHeader, useBudgetHeaderHeight } from '@/components/money/BudgetHeader';
import { CardDeck } from '@/components/money/CardDeck';
import { CATEGORY_ICONS } from '@/components/money/categoryIcons';
import { Frost } from '@/components/money/Frost';
import { LimitSheet } from '@/components/money/LimitSheet';
import { CARD_LOOK, CARD_RATIO, CardBack, CardFront } from '@/components/money/MetalCard';
import { SpentPanel } from '@/components/money/SpentPanel';
import { PressableScale } from '@/components/PressableScale';
import { SafeSection } from '@/components/SafeSection';
import { Screen, SectionTitle } from '@/components/Screen';
import { SettingSwitch } from '@/components/SettingSwitch';
import { NoTripState, TripBand } from '@/components/TripSwitcher';
import { useNow } from '@/data/hooks';
import { TIERS } from '@/logic/comfortZone';
import { addDays, daysInRange, formatDay, formatRange, isoFromEpoch, weekday } from '@/logic/dates';
import { netBalances, settleUp } from '@/logic/settleUp';
import { byDay, categorize, groupByDay, safeCents, shareOf, SPEND_CATEGORIES } from '@/logic/spending';
import { cardExpenses, cardFacts, cardView, lensAmount, tripClock, TripCardId, TRIP_CARDS } from '@/logic/tripCards';
import type { Expense } from '@/models';
import { useTabBarInset } from '@/navigation/FloatingTabBar';
import type { RootStackParamList } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { getMyCap } from '@/services/moneyService';
import { useCardStore } from '@/stores/cardStore';
import { toast } from '@/stores/toastStore';
import { stageFor } from '@/theme/metals';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { nameOf, TripData, useTripData } from '@/viewmodels/useTripData';
import { useCurrentTrip } from '@/viewmodels/useTrips';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Budgeting: the trip's money as a stack of metal cards. My share, the crew's total and what I paid
 * are three ways of looking at the same expenses, and everything below follows the card in front.
 */
export default function BudgetScreen() {
  useScreenTips('budget');
  const current = useCurrentTrip();
  const data = useTripData(current?.trip.id ?? null);
  if (current && data) return <TripBudget key={data.trip.id} data={data} />;
  return (
    <Screen tabInset edges={[]}>
      <TripBand title="Budgeting" current={current} />
      <NoTripState what="your trip budget" />
    </Screen>
  );
}

function TripBudget({ data }: { data: TripData }) {
  const navigation = useNavigation<Nav>();
  const { colors, spacing } = useTheme();
  const focused = useIsFocused();
  const calm = useCalmMotion();
  const tabPad = useTabBarInset();
  const today = isoFromEpoch(useNow(60_000));
  const { trip, uid } = data;

  const [front, setFront] = useState<TripCardId>('mine');
  const [flipped, setFlipped] = useState(false);
  const [holding, setHolding] = useState(false);
  const [cap, setCap] = useState<number | null>(null);
  // Counts openings, so the sheet starts fresh each time but can still animate closed.
  const [limitSheet, setLimitSheet] = useState({ open: false, turn: 0 });
  const frozen = useCardStore((s) => s.isFrozen(uid, trip.id));
  const hideAmounts = useCardStore((s) => s.hideAmounts);

  // Re-read the private cap whenever the tab gains focus: it can change on the full cap page. A
  // failed or late read is ignored; the cap simply stays unknown.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getMyCap(trip.id)
        .then((c) => alive && setCap(c && safeCents(c.dailyCapCents) > 0 ? safeCents(c.dailyCapCents) : null))
        .catch(() => alive && setCap(null));
      return () => {
        alive = false;
      };
    }, [trip.id]),
  );

  const { ref, setOffset, scrollTo } = useTourScroll(tabPad);
  const y = useSharedValue(0);
  const tucked = useSharedValue(0);
  const { width: screen } = useWindowDimensions();
  const cardWidth = Math.min(screen - spacing.screen * 2, 400);
  const cardHeight = cardWidth / CARD_RATIO;
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
    tucked.value = Math.min(1, Math.max(0, e.contentOffset.y / cardHeight));
    scheduleOnRN(setOffset, e.contentOffset.y);
  });

  const show = (id: TripCardId) => {
    setFlipped(false);
    setFront(id);
  };
  const toTop = () => ref.current?.scrollTo({ y: 0, animated: !calm });
  const toggleFreeze = () => {
    // Freezing is about my own spending, so my card comes forward for it.
    show('mine');
    useCardStore.getState().setFrozen(uid, trip.id, !frozen);
    haptic.thud();
    toast(frozen ? 'Unfrozen. Spend away.' : 'Frozen. Atlas will check with you before you add an expense.');
  };
  const openLimit = () => {
    show('mine');
    setLimitSheet((l) => ({ open: true, turn: l.turn + 1 }));
  };

  const input = { expenses: data.expenses, uid, startDate: trip.startDate, endDate: trip.endDate, capCents: cap };
  const view = cardView(front, input);
  const mine = front === 'mine' ? view : cardView('mine', input);
  const rawNet = netBalances(data.expenses, data.payments, data.memberUids)[uid] ?? 0;
  const net = Number.isFinite(rawNet) ? rawNet : 0;
  const me = data.memberByUid.get(uid)?.displayName ?? 'You';
  const people = data.members.length;
  const crewLine = `${people} ${people === 1 ? 'traveler' : 'travelers'}`;
  const meta: Record<TripCardId, string> = {
    mine: ['Private to you', frozen ? 'Frozen' : null].filter(Boolean).join(' · '),
    crew: `${crewLine} · Everyone sees this`,
    paid: 'What you covered at the till',
  };

  return (
    <AmountsProvider hidden={hideAmounts && !holding}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {focused ? <StatusBar style="light" /> : null}
        <BudgetHeader trip={trip} front={front} tucked={tucked} onCard={toTop} onAdd={() => navigation.navigate('AddExpense', { tripId: trip.id })} />
        <Animated.ScrollView ref={ref} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabPad }}>
          <TourScrollContext.Provider value={scrollTo}>
            <SafeSection name="Your cards">
              <Stage cardHeight={cardHeight} y={y}>
                <TourTarget id="budget.summary">
                  <CardDeck
                    width={cardWidth}
                    front={front}
                    onFront={show}
                    flipped={flipped}
                    onFlip={() => setFlipped((f) => !f)}
                    onPeek={hideAmounts ? setHolding : undefined}
                    live={focused}
                    spoken={meta[front]}
                    renderFront={(id, light) => (
                      <>
                        <CardFront id={id} width={cardWidth} light={light} tripName={trip.name} holder={id === 'crew' ? crewLine : me} dates={formatRange(trip.startDate, trip.endDate)} />
                        {id === 'mine' ? <Frost on={frozen} width={cardWidth} height={cardHeight} /> : null}
                      </>
                    )}
                    renderBack={(id) => <CardBack id={id} width={cardWidth} facts={cardFacts(id, { ...input, today, memberCount: people, net })} />}
                  />
                </TourTarget>
                <CardName front={front} meta={meta[front]} onPick={show} hint={hideAmounts ? 'Hold the card to peek at the amounts' : null} />
              </Stage>
            </SafeSection>

            <View style={{ paddingHorizontal: spacing.screen }}>
              <View style={styles.actions}>
                <Action icon={frozen ? 'snow' : 'snow-outline'} label={frozen ? 'Unfreeze' : 'Freeze'} hint={frozen ? undefined : 'Asks you before you add an expense'} on={frozen} onPress={toggleFreeze} />
                <Action icon={flipped ? 'close' : 'card-outline'} label={flipped ? 'Hide' : 'Details'} hint="Turns the card over" on={flipped} onPress={() => setFlipped((f) => !f)} />
                <TourTarget id="budget.cap" style={{ flex: 1 }}>
                  <Action icon="speedometer-outline" label="Limit" hint="Set your private limit for this trip" onPress={openLimit} />
                </TourTarget>
                <Action icon="qr-code-outline" label="Scan bill" hint="Join a friend’s bill" onPress={() => navigation.navigate('ScanReceipt', { tripId: trip.id })} />
              </View>

              <SafeSection name="Spending">
                <SpentPanel
                  id={front}
                  view={view}
                  clock={tripClock(trip.startDate, trip.endDate, today)}
                  note={front === 'crew' ? `${crewLine} · ${tripClock(trip.startDate, trip.endDate, today)}` : 'Settle up works out who owes you'}
                  onSetLimit={openLimit}
                  amountsOff={hideAmounts}
                  onToggleHidden={() => useCardStore.getState().setHideAmounts(!hideAmounts)}
                />
              </SafeSection>
              <SafeSection name="Your balance">
                <TourTarget id="budget.settle">
                  <BalanceCard data={data} net={net} />
                </TourTarget>
              </SafeSection>
              <SafeSection name="Spending by day">
                <DailySpend data={data} cap={cap} />
              </SafeSection>
              <CardSettings />
              <SafeSection name="Transactions">
                <Transactions data={data} front={front} onShowAll={() => show('crew')} />
              </SafeSection>
            </View>
          </TourScrollContext.Provider>
        </Animated.ScrollView>
        <LimitSheet
          key={limitSheet.turn}
          visible={limitSheet.open}
          onClose={() => setLimitSheet((l) => ({ ...l, open: false }))}
          trip={trip}
          capCents={cap}
          spentCents={mine.spent}
          onSaved={setCap}
          onPrivacy={() => navigation.navigate('BudgetCap', { tripId: trip.id })}
        />
      </View>
    </AmountsProvider>
  );
}

/* ───────────────────────────── The stage ───────────────────────────── */

/** The dark stage behind the cards. Its contents shrink up into the header as the page scrolls. */
function Stage({ cardHeight, y, children }: { cardHeight: number; y: { value: number }; children: ReactNode }) {
  const { isDark } = useTheme();
  const calm = useCalmMotion();
  const top = useBudgetHeaderHeight();
  const { fill } = stageFor(isDark);
  const shrink = useAnimatedStyle(() => {
    const t = calm ? 0 : interpolate(y.value, [0, cardHeight], [0, 1], Extrapolation.CLAMP);
    return { opacity: 1 - t * t, transform: [{ translateX: t * 60 }, { translateY: t * cardHeight * 0.22 }, { scale: 1 - t * 0.45 }] };
  });
  return (
    <View>
      {/* Pulling the page down shows more stage, not the page colour. */}
      <View style={[styles.overscroll, { backgroundColor: fill[0] }]} />
      <LinearGradient colors={fill} style={[styles.stage, { paddingTop: top + 12 }]}>
        <Animated.View style={[styles.stageBody, shrink]}>{children}</Animated.View>
      </LinearGradient>
    </View>
  );
}

function CardName({ front, meta, hint, onPick }: { front: TripCardId; meta: string; hint: string | null; onPick: (id: TripCardId) => void }) {
  const { type, isDark } = useTheme();
  const stage = stageFor(isDark);
  return (
    <View style={styles.name}>
      <Text style={[type.h3, { color: stage.ink }]}>{CARD_LOOK[front].label}</Text>
      <Text style={[type.caption, { color: stage.subtle, marginTop: 2, textAlign: 'center' }]}>{hint ?? meta}</Text>
      <View accessibilityRole="tablist" style={styles.dots}>
        {TRIP_CARDS.map((id) => (
          <PressableScale
            key={id}
            onPress={() => onPick(id)}
            feedback="select"
            accessibilityRole="tab"
            accessibilityLabel={`${CARD_LOOK[id].label} card`}
            accessibilityState={{ selected: id === front }}
            aria-selected={id === front}
            style={styles.dotTarget}
          >
            <View style={[styles.pageDot, { backgroundColor: stage.ink, opacity: id === front ? 1 : 0.34, width: id === front ? 20 : 7 }]} />
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

function Action({ icon, label, hint, on = false, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; hint?: string; on?: boolean; onPress: () => void }) {
  const { colors, type, shadows, isDark, highContrast } = useTheme();
  return (
    <PressableScale onPress={onPress} scaleTo={0.92} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} style={styles.action}>
      <View
        style={[
          styles.actionIcon,
          { backgroundColor: on ? colors.primary : colors.surface, borderColor: on ? colors.primary : highContrast ? colors.outline : colors.glassBorder, boxShadow: isDark ? undefined : shadows.card },
        ]}
      >
        <Ionicons name={icon} size={23} color={on ? colors.onPrimary : colors.text} />
      </View>
      <Text style={[type.caption, { color: colors.text, marginTop: 8, textAlign: 'center' }]}>{label}</Text>
    </PressableScale>
  );
}

function CardSettings() {
  const { colors } = useTheme();
  const { hideAmounts, limitAlerts, setHideAmounts, setLimitAlerts } = useCardStore();
  return (
    <>
      <SectionTitle title="Card settings" />
      <Card padded={false} style={styles.panel}>
        <SettingSwitch icon="eye-off-outline" title="Hide amounts" body="Shows dots on this tab. Hold a card to peek." value={hideAmounts} onChange={setHideAmounts} />
        <View style={{ height: 1, marginLeft: 68, backgroundColor: colors.border }} />
        <SettingSwitch icon="notifications-outline" title="Limit alerts" body="Tells you when an expense takes you past 80% of your limit." value={limitAlerts} onChange={setLimitAlerts} />
      </Card>
    </>
  );
}

/* ───────────────────────────── Balance and days ───────────────────────────── */

function BalanceCard({ data, net }: { data: TripData; net: number }) {
  const { money, spoken } = useAmounts();
  const navigation = useNavigation<Nav>();
  const { colors, type, isDark, highContrast, shadows } = useTheme();
  const transfers = settleUp(netBalances(data.expenses, data.payments, data.memberUids));
  const tone = net > 0 ? colors.success : net < 0 ? colors.warning : colors.subtle;
  return (
    <PressableScale
      onPress={() => navigation.navigate('SettleUp', { tripId: data.trip.id })}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${net > 0 ? `You’re owed ${spoken(net)}` : net < 0 ? `You owe ${spoken(-net)}` : 'All square'}. ${transfers.length} payments to settle the trip. Open Settle up.`}
      style={[styles.ticket, { marginTop: 12, backgroundColor: colors.surface, borderColor: highContrast ? colors.outline : colors.glassBorder, boxShadow: isDark ? undefined : shadows.soft }]}
    >
      <View style={styles.row}>
        <View style={[styles.balanceIcon, { backgroundColor: net > 0 ? colors.successSoft : net < 0 ? colors.warningSoft : colors.surfaceRaised }]}>
          <Ionicons name={net > 0 ? 'arrow-down' : net < 0 ? 'arrow-up' : 'checkmark'} size={20} color={tone} />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[type.caption, { color: colors.subtle }]}>{net > 0 ? 'You’re owed' : net < 0 ? 'You owe' : 'Balance'}</Text>
          <Text style={[type.h2, { color: tone, marginTop: 2 }]}>{net === 0 ? 'All square' : money(Math.abs(net))}</Text>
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

function DailySpend({ data, cap }: { data: TripData; cap: number | null }) {
  const { colors, type } = useTheme();
  const { hidden, money } = useAmounts();
  const today = isoFromEpoch(useNow(60_000));
  const zone = data.comfort && data.comfort.publishedCount > 0 ? (TIERS[data.comfort.minTier] ?? null) : null;
  const zoneMax = zone?.maxCents ?? null;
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
            <Text style={[type.h2, { color: colors.text, marginTop: 2 }]}>{money(dayCount === 0 && before > 0 ? before : avg, { whole: true })}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[type.caption, { color: colors.subtle }]}>{cap != null ? 'Your daily limit' : 'Comfort zone'}</Text>
            <Text style={[type.h2, { color: colors.success, marginTop: 2 }]}>{limit != null ? money(limit, { whole: true }) : '—'}</Text>
          </View>
        </View>
        <SpendBars hideValues={hidden} bars={series.map((d) => ({ key: d.day, label: d.day === 'before' ? 'Before' : d.day === today ? 'Today' : weekday(d.day).slice(0, 3), value: d.cents, highlight: d.day === today }))} limit={limit} />
        <Text style={[type.caption, { color: colors.subtle, marginTop: 12 }]}>{zone ? `The crew’s comfort zone is ${zone.symbol}, ${zone.label}. ` : ''}Amber ▲ days go over.</Text>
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

function Transactions({ data, front, onShowAll }: { data: TripData; front: TripCardId; onShowAll: () => void }) {
  const navigation = useNavigation<Nav>();
  const { colors, type } = useTheme();
  const { money } = useAmounts();
  const today = isoFromEpoch(useNow(60_000));
  const list = cardExpenses(front, data.expenses, data.uid);
  const groups = groupByDay(list);
  const others = data.expenses.length - list.length;
  return (
    <>
      <SectionTitle title="Transactions" action={others > 0 ? { label: `Show all ${data.expenses.length}`, onPress: onShowAll } : undefined} />
      {groups.length === 0 ? (
        <Card style={styles.panel}>
          <Text style={[type.body, { color: colors.subtle }]}>
            {others > 0 ? 'None on this card. The crew’s other expenses are on Crew total.' : 'No expenses yet. Tap + to log one, or leave it open so the crew can scan its QR to join.'}
          </Text>
        </Card>
      ) : (
        groups.map((g) => (
          <View key={g.day} style={{ marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4 }}>
              <Text style={[type.label, { color: colors.subtle }]}>{dayLabel(g.day, today)}</Text>
              <Text style={[type.label, { color: colors.subtle }]}>{money(g.items.reduce((s, e) => s + lensAmount(front, e, data.uid), 0), { whole: true })}</Text>
            </View>
            {g.items.map((e) => (
              <TxTicket key={e.id} e={e} data={data} front={front} onPress={() => navigation.navigate('ExpenseDetail', { tripId: data.trip.id, expenseId: e.id })} />
            ))}
          </View>
        ))
      )}
    </>
  );
}

/** One expense as a ticket: what it adds to this card on top, who paid and the rest under the tear line. */
function TxTicket({ e, data, front, onPress }: { e: Expense; data: TripData; front: TripCardId; onPress: () => void }) {
  const { colors, type, isDark, highContrast, shadows } = useTheme();
  const { money, spoken } = useAmounts();
  const category = categorize(e);
  const cat = SPEND_CATEGORIES[category];
  const mine = shareOf(e, data.uid);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${e.description}, ${spoken(safeCents(e.amountCents))}, ${cat.label}, paid by ${nameOf(data, e.payerUid)}. Your share: ${spoken(mine)}.${e.open ? ' Open for joining.' : ''}`}
      style={[styles.ticket, { marginBottom: 8, backgroundColor: colors.surface, borderColor: highContrast ? colors.outline : colors.glassBorder, boxShadow: isDark ? undefined : shadows.soft }]}
    >
      <View style={styles.row}>
        <View style={[styles.txIcon, { backgroundColor: `${cat.color}26` }]}>
          <Ionicons name={CATEGORY_ICONS[category]} size={19} color={colors.text} />
        </View>
        <Text style={[type.h3, { color: colors.text, flex: 1, marginHorizontal: 12 }]} numberOfLines={1}>
          {e.description}
        </Text>
        <Text style={[type.h3, { color: colors.text }]}>{money(lensAmount(front, e, data.uid))}</Text>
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
          <Text style={[type.label, { color: colors.accentText }]}>{front === 'mine' ? `of ${money(safeCents(e.amountCents))}` : `Your share ${money(mine)}`}</Text>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -800, height: 800 },
  stage: { borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden' },
  stageBody: { alignItems: 'center' },
  name: { alignItems: 'center', paddingTop: 20, paddingBottom: 8, paddingHorizontal: 24 },
  dots: { flexDirection: 'row', marginTop: 2 },
  dotTarget: { minWidth: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  pageDot: { height: 7, borderRadius: 4 },
  actions: { flexDirection: 'row', marginTop: 24 },
  action: { flex: 1, alignItems: 'center' },
  actionIcon: { width: 60, height: 60, borderRadius: 30, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ticket: { borderRadius: 20, borderWidth: 1, padding: 16 },
  panel: { borderRadius: 20 },
  balanceIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  txIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
