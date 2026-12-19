import { ReactNode, useMemo } from 'react';
import { ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { AvatarStack } from '@/components/AvatarStack';
import { Card } from '@/components/Card';
import { CardArt } from '@/components/CardArt';
import { CountdownPill } from '@/components/CountdownPill';
import { EmptyState } from '@/components/EmptyState';
import { GlassView } from '@/components/GlassView';
import { IconButton } from '@/components/IconButton';
import { ItemThumb } from '@/components/ItemThumb';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProgressRing } from '@/components/ProgressRing';
import { SectionTitle } from '@/components/Screen';
import { tripWhen } from '@/components/TripCard';
import { useNow } from '@/data/hooks';
import { stretchLevel, TIERS } from '@/logic/comfortZone';
import { deckProgress } from '@/logic/deckBuilder';
import { clockOf, diffDays, formatDay, formatDuration, formatRange, formatTime, isoFromEpoch, minToTime, relativeDays, timeToMin } from '@/logic/dates';
import { finishedSwipers } from '@/logic/consensus';
import { formatInviteCode } from '@/logic/inviteCode';
import { inviteMessage, type SocialTarget } from '@/logic/socialLinks';
import { STAGE_ORDER, STAGES, tripDayNumber, tripLengthDays } from '@/logic/lifecycle';
import { formatCents } from '@/logic/money';
import { summaryText } from '@/logic/needs';
import { endMin, findIssues, isFlight, isSequenced, itemsForDay, startMin } from '@/logic/schedule';
import { netBalances, settleUp } from '@/logic/settleUp';
import { burnCopy, burnStatus } from '@/logic/tripBurn';
import { estimateTravel } from '@/logic/geo';
import { itemParticipants, perHeadCents } from '@/logic/ghostPrevention';
import type { RootScreenProps } from '@/navigation/types';
import { confirmAction } from '@/services/dialog';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { shareToSocialApp } from '@/services/socialShareService';
import { closeDeck } from '@/services/tripService';
import { toast } from '@/stores/toastStore';
import { PhotoFill, usePlacePhoto } from '@/components/PlacePhoto';
import { covers, tripCover } from '@/theme/images';
import { features } from '@/config/features';
import { useTheme } from '@/theme/theme';
import { deckDecision, DecisionEntry, TripData, useDecisions, useNeedsSummary, useTripData } from '@/viewmodels/useTripData';

type Nav = RootScreenProps<'TripOverview'>['navigation'];

export default function TripOverviewScreen({ navigation, route }: RootScreenProps<'TripOverview'>) {
  useScreenTips('tripOverview');
  const { colors, type } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const data = useTripData(route.params.tripId);
  const decisions = useDecisions(data);
  const needs = useNeedsSummary(data);
  const photo = usePlacePhoto(data?.trip.place, data ? tripCover(data.trip) : null);

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingHorizontal: 24 }}>
        <IconButton icon="chevron-back" accessibilityLabel="Back" onPress={() => navigation.goBack()} />
        <EmptyState icon="map-outline" title="Trip not found" message="It may have been deleted, or you’re no longer a member." />
      </View>
    );
  }
  const { trip, stage, members } = data;
  const open = [...decisions.values()].filter((d) => d.view.state !== 'locked').sort((a, b) => a.decision.deadlineAt - b.decision.deadlineAt);
  const heroH = Math.round(Math.max(360, Math.min(500, winH * 0.52))) + insets.top;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TourScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        {/* Hero photo: the trip's name in the serif, where and when, then the crew on a frosted strip. */}
        <View style={{ height: heroH }}>
          <PhotoFill source={photo} label={`Photo of ${trip.destination}`} iconSize={64} />
          <LinearGradient colors={['rgba(20,15,10,0.34)', 'rgba(20,15,10,0)', 'rgba(20,15,10,0.82)']} locations={[0, 0.32, 1]} style={StyleSheet.absoluteFill} />
          <View style={[styles.heroTop, { paddingTop: insets.top + 8 }]}>
            <IconButton icon="chevron-back" accessibilityLabel="Back" onPress={() => navigation.goBack()} variant="glass" size={48} />
            <TourTarget id="tripOverview.settings">
              <IconButton icon="settings-outline" accessibilityLabel="Trip settings and members" onPress={() => navigation.navigate('TripSettings', { tripId: trip.id })} variant="glass" size={48} />
            </TourTarget>
          </View>
          <View style={styles.heroText}>
            <Text style={[type.label, { color: 'rgba(255,255,255,0.9)' }]} numberOfLines={1}>
              {trip.destination}
            </Text>
            <Text accessibilityRole="header" style={[type.hero, { color: '#fff', marginTop: 4 }]} numberOfLines={2}>
              {trip.name}
            </Text>
            <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.9)', marginTop: 6 }]}>
              {formatRange(trip.startDate, trip.endDate)} · {tripLengthDays(trip)} days
            </Text>
          </View>
          <PressableScale
            onPress={() => navigation.navigate('TripSettings', { tripId: trip.id })}
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel={`${members.length} travelers. Open members`}
            style={styles.crewWrap}
          >
            <GlassView tone="photo" intensity={30} style={styles.crew}>
              <AvatarStack avatars={members.map((m) => m.avatar)} size={36} max={2} borderColor="rgba(255,255,255,0.9)" />
              <View style={{ flex: 1, marginHorizontal: 12 }}>
                <Text style={[type.h3, { color: '#fff' }]} numberOfLines={2}>
                  {members.length} {members.length === 1 ? 'traveler' : 'travelers'}
                </Text>
                <Text style={[type.caption, { color: 'rgba(255,255,255,0.78)', marginTop: 2 }]} numberOfLines={2}>
                  {STAGES[stage].status} · {STAGES[stage].label} stage
                </Text>
              </View>
              <View style={styles.when}>
                <Ionicons name={STAGES[stage].icon} size={14} color="#fff" style={{ marginRight: 4 }} />
                <Text style={[type.caption, { color: '#fff' }]}>{tripWhen({ trip, stage, members })}</Text>
              </View>
            </GlassView>
          </PressableScale>
          {photo && typeof photo === 'object' ? <Text style={[type.micro, styles.credit]}>Photo: Wikimedia Commons</Text> : null}
        </View>

        {/* Sheet */}
        <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
          {/* The crew strip on the photo already says the stage, so the sheet opens with what to do. */}
          <Text style={[type.body, { color: colors.subtle }]}>{STAGES[stage].blurb}</Text>

          <OfflineBanner />
          <TourTarget id="tripOverview.stage">
            <StageTrack current={stage} />
          </TourTarget>
          {stage === 'dream' ? <DreamCard data={data} decisions={decisions} navigation={navigation} /> : null}
          {stage === 'plan' ? <PlanCard data={data} decisions={decisions} navigation={navigation} /> : null}
          {stage === 'go' ? <GoCard data={data} navigation={navigation} /> : null}
          {stage === 'remember' ? <RememberCard data={data} navigation={navigation} /> : null}

          <ComingUp data={data} navigation={navigation} />

          {open.length > 0 ? (
            <>
              <SectionTitle title="Open decisions" />
              {open.map((d, i) => {
                const row = <DecisionRow key={d.decision.id} entry={d} onPress={() => navigation.navigate('Decision', { tripId: trip.id, subjectType: d.decision.subject.type, refId: d.decision.subject.refId, decisionId: d.decision.id })} />;
                return i === 0 ? (
                  <TourTarget key={d.decision.id} id="tripOverview.decisions">
                    {row}
                  </TourTarget>
                ) : (
                  row
                );
              })}
            </>
          ) : null}

          {/* Decisions come before travel: they have deadlines. Travel isn't shown once the trip is over. */}
          {features.booking && stage !== 'remember' ? <TravelCard data={data} navigation={navigation} /> : null}

          <SectionTitle title="Your crew" />
          <TourTarget id="tripOverview.invite">
            <InviteCard code={trip.inviteCode} name={trip.name} />
          </TourTarget>

          {needs.length > 0 ? (
            <Card style={{ marginTop: 12 }} onPress={() => navigation.navigate('Needs')} accessibilityLabel={`Group needs: ${summaryText(needs)}. Edit yours.`}>
              <View style={styles.row}>
                <Ionicons name="accessibility-outline" size={20} color={colors.text} style={{ marginRight: 12 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.h3, { color: colors.text }]}>Group needs</Text>
                  <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>{summaryText(needs)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
              </View>
            </Card>
          ) : null}
        </View>
      </TourScrollView>
    </View>
  );
}

/* ───────────────────────────── Stage track ───────────────────────────── */

function StageTrack({ current }: { current: TripData['stage'] }) {
  const { colors, type, textScale } = useTheme();
  const idx = STAGE_ORDER.indexOf(current);
  return (
    <View accessible accessibilityLabel={`Stage ${idx + 1} of 4: ${STAGES[current].label}. ${STAGES[current].blurb}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 }}>
      {STAGE_ORDER.map((s, i) => {
        const done = i < idx;
        const on = i === idx;
        return (
          <View
            key={s}
            style={{
              flexGrow: 1, flexBasis: textScale > 1.1 ? '45%' : 0,
              minHeight: 44,
              borderRadius: 22,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? colors.primary : colors.surfaceRaised,
            }}
          >
            {done ? <Ionicons name="checkmark" size={14} color={colors.subtle} style={{ marginRight: 4 }} /> : null}
            <Text style={[type.caption, { color: on ? colors.onPrimary : done ? colors.subtle : colors.text }]}>{STAGES[s].label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/* ───────────────────────────── Coming up ───────────────────────────── */

function ComingUp({ data, navigation }: { data: TripData; navigation: Nav }) {
  const { colors, type, isDark, shadows } = useTheme();
  const now = useNow(60_000);
  const today = isoFromEpoch(now);
  const nowMin = timeToMin(clockOf(now));
  const from = today > data.trip.startDate ? today : data.trip.startDate;
  const upcoming = data.items
    .filter((i) => i.day && i.status !== 'cancelled' && i.kind !== 'lodging' && i.day >= from)
    // Today, only what hasn't finished yet.
    .filter((i) => i.day !== today || !i.startTime || timeToMin(i.startTime) + i.durationMin > nowMin)
    .sort((a, b) => `${a.day} ${a.startTime ?? ''}`.localeCompare(`${b.day} ${b.startTime ?? ''}`))
    .slice(0, 8);
  if (upcoming.length === 0) return null;
  return (
    <>
      <SectionTitle title="Coming up" action={{ label: 'See all', onPress: () => navigation.navigate('Tabs', { screen: 'Plan' }) }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24, marginVertical: -12 }} contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 12, gap: 12 }}>
        {upcoming.map((item) => {
          const perHead = perHeadCents(item, itemParticipants(item, data.memberUids).length);
          const dayN = diffDays(data.trip.startDate, item.day!) + 1;
          return (
            <PressableScale
              key={item.id}
              onPress={() => navigation.navigate('ItemDetail', { tripId: data.trip.id, itemId: item.id })}
              scaleTo={0.97}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}. Day ${dayN}${item.startTime ? ` at ${formatTime(item.startTime)}` : ''}.${perHead > 0 ? ` About ${formatCents(perHead, { whole: true })} per person.` : ''} ${item.status === 'proposed' ? 'Proposed.' : ''}`}
              style={[styles.plan, { backgroundColor: isDark ? colors.surface : colors.surface, boxShadow: isDark ? undefined : shadows.soft }]}
            >
              <ItemThumb item={item} cards={data.cards} width="100%" height={150} radius={22} />
              <Text style={[type.h3, { color: colors.text, marginTop: 12, marginHorizontal: 4 }]} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={[type.caption, { color: colors.subtle, marginTop: 4, marginHorizontal: 4 }]} numberOfLines={1}>
                Day {dayN}
                {item.startTime ? ` · ${formatTime(item.startTime)}` : ''}
                {perHead > 0 ? ` · ${formatCents(perHead, { whole: true })}/person` : ''}
              </Text>
              <View style={[styles.row, { marginTop: 8, marginHorizontal: 4 }]}>
                <Ionicons name={item.status === 'confirmed' ? 'checkmark-circle-outline' : 'time-outline'} size={15} color={colors.text} style={{ marginRight: 4 }} />
                <Text style={[type.caption, { color: colors.text, flex: 1 }]}>{item.status === 'confirmed' ? 'Confirmed' : 'Proposed'}</Text>
                <View style={[styles.planGo, { backgroundColor: colors.primary }]}>
                  <Ionicons name="arrow-forward" size={18} color={colors.onPrimary} />
                </View>
              </View>
            </PressableScale>
          );
        })}
      </ScrollView>
    </>
  );
}
/* ───────────────────────────── Stage cards ───────────────────────────── */

function StageCard({ title, children, primary, secondary }: { title: string; children: ReactNode; primary: ReactNode; secondary?: ReactNode }) {
  const { colors, type } = useTheme();
  return (
    <Card style={{ marginTop: 16 }}>
      <Text style={[type.overline, { color: colors.subtle }]}>{title}</Text>
      <View style={{ marginTop: 12 }}>{children}</View>
      <View style={{ marginTop: 16, gap: 12 }}>
        {primary}
        {secondary ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{secondary}</View> : null}
      </View>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors, type } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1 }}>
      <Text style={[type.h2, { color: colors.text }]}>{value}</Text>
      <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>{label}</Text>
    </View>
  );
}

function DreamCard({ data, decisions, navigation }: { data: TripData; decisions: Map<string, DecisionEntry>; navigation: Nav }) {
  const { colors, type } = useTheme();
  const finished = finishedSwipers(data.cards, data.swipes, data.memberUids).length;
  const mine = deckProgress(data.cards, data.swipes, data.uid);
  const deck = deckDecision(data, decisions);
  const zone = data.comfort;

  const close = async () => {
    const ok = await confirmAction('Close the deck?', 'Matched and must-do cards become ideas on the itinerary, and the trip moves to Plan. You can reopen it later.', 'Close deck');
    if (!ok) return;
    try {
      const n = closeDeck(data.trip);
      haptic.success();
      toast(n === 0 ? 'Deck closed. Nothing matched yet — add plans to the itinerary directly.' : `${n} matched ${n === 1 ? 'card is' : 'cards are'} now on the itinerary.`, { tone: 'success' });
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
    }
  };

  return (
    <StageCard
      title="Dream · shape the trip"
      primary={<PrimaryButton label={mine.done < mine.total ? `Swipe the deck · ${mine.total - mine.done} left` : 'See what matched'} icon="heart" onPress={() => (mine.done < mine.total ? navigation.navigate('Deck', { tripId: data.trip.id }) : navigation.navigate('GroupDeck', { tripId: data.trip.id }))} />}
      secondary={
        <>
          <PrimaryButton label="My budget" icon="lock-closed-outline" variant="secondary" size="md" style={styles.stageBtn} onPress={() => navigation.navigate('BudgetCap', { tripId: data.trip.id })} />
          {data.isOrganizer ? <PrimaryButton label="Close deck" icon="checkmark-done" variant="secondary" size="md" style={styles.stageBtn} onPress={close} /> : null}
        </>
      }
    >
      <View style={styles.row}>
        <ProgressRing ratio={data.memberUids.length ? finished / data.memberUids.length : 0} label={`${finished}/${data.memberUids.length}`} sublabel="done" size={72} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={[type.h3, { color: colors.text }]}>{finished} of {data.memberUids.length} {data.memberUids.length === 1 ? 'traveler' : 'travelers'} finished the deck</Text>
          <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>
            You: {mine.done}/{mine.total} cards · Comfort zone: {zone && zone.publishedCount > 0 ? `${TIERS[zone.minTier].symbol} ${TIERS[zone.minTier].label}` : 'not set yet'}
          </Text>
          {deck ? <View style={{ marginTop: 8 }}><CountdownPill entry={deck} compact /></View> : null}
        </View>
      </View>
    </StageCard>
  );
}

function PlanCard({ data, decisions, navigation }: { data: TripData; decisions: Map<string, DecisionEntry>; navigation: Nav }) {
  const { colors, type } = useTheme();
  const today = isoFromEpoch(useNow(60_000));
  const confirmed = data.items.filter((i) => i.status === 'confirmed').length;
  const proposed = data.items.filter((i) => i.status === 'proposed').length;
  const issues = findIssues(data.items).length;
  const next = [...decisions.values()].filter((d) => d.view.state === 'open' || d.view.state === 'warning').sort((a, b) => a.decision.deadlineAt - b.decision.deadlineAt)[0];
  return (
    <StageCard
      title="Plan · lock it in"
      primary={<PrimaryButton label="Open itinerary" icon="calendar" onPress={() => navigation.navigate('Tabs', { screen: 'Plan' })} />}
      secondary={
        <>
          <PrimaryButton label="Packing list" icon="checkbox-outline" variant="secondary" size="md" style={styles.stageBtn} onPress={() => navigation.navigate('Checklist', { tripId: data.trip.id })} />
          <PrimaryButton label="Budget" icon="wallet-outline" variant="secondary" size="md" style={styles.stageBtn} onPress={() => navigation.navigate('Tabs', { screen: 'Budget' })} />
        </>
      }
    >
      <View style={styles.row}>
        <Stat label="days to go" value={String(Math.max(0, diffDays(today, data.trip.startDate)))} />
        <Stat label="confirmed" value={String(confirmed)} />
        <Stat label="ideas to schedule" value={String(proposed)} />
        <Stat label={issues === 1 ? 'conflict' : 'conflicts'} value={String(issues)} />
      </View>
      {next ? (
        <PressableScale onPress={() => navigation.navigate('Decision', { tripId: data.trip.id, subjectType: next.decision.subject.type, refId: next.decision.subject.refId, decisionId: next.decision.id })} accessibilityRole="button" accessibilityLabel={`Next decision: ${next.decision.title}`} style={{ marginTop: 16 }}>
          <Text style={[type.label, { color: colors.text, marginBottom: 8 }]}>Next decision: {next.decision.title}</Text>
          <CountdownPill entry={next} />
        </PressableScale>
      ) : null}
    </StageCard>
  );
}

function GoCard({ data, navigation }: { data: TripData; navigation: Nav }) {
  const { colors, type } = useTheme();
  const now = useNow(30_000);
  const today = isoFromEpoch(now);
  const nowMin = timeToMin(clockOf(now));
  const todays = itemsForDay(data.items, today).filter((i) => i.status === 'confirmed' && isSequenced(i));
  const current = todays.find((i) => startMin(i) <= nowMin && nowMin < endMin(i));
  const next = todays.find((i) => startMin(i) > nowMin);
  const travel = current && next ? estimateTravel(current.location, next.location, next.travelMode) : null;
  const spentToday = data.expenses.filter((e) => e.day === today).reduce((s, e) => s + (e.splitCents[data.uid] ?? 0), 0);
  const level = stretchLevel(spentToday, data.comfort);
  const dayN = tripDayNumber(data.trip, today);

  return (
    <StageCard
      title={`Go · day ${dayN ?? '—'} of ${tripLengthDays(data.trip)}`}
      primary={<PrimaryButton label="Add expense" icon="add-circle-outline" onPress={() => navigation.navigate('AddExpense', { tripId: data.trip.id })} />}
      secondary={
        <>
          <PrimaryButton label="Check in" icon="location-outline" variant="secondary" size="md" style={styles.stageBtn} onPress={() => navigation.navigate('AddMemory', { tripId: data.trip.id, kind: 'checkin' })} />
          <PrimaryButton label="Memory" icon="camera-outline" variant="secondary" size="md" style={styles.stageBtn} onPress={() => navigation.navigate('AddMemory', { tripId: data.trip.id, kind: 'photo' })} />
        </>
      }
    >
      {current || next ? (
        <View style={{ gap: 12 }}>
          {current ? <TimelineRow label="Now" item={current} onPress={() => navigation.navigate('ItemDetail', { tripId: data.trip.id, itemId: current.id })} /> : null}
          {next ? <TimelineRow label="Next" item={next} onPress={() => navigation.navigate('ItemDetail', { tripId: data.trip.id, itemId: next.id })} /> : null}
          {travel ? (
            <Text style={[type.caption, { color: colors.subtle }]}>
              ~{travel.minutes} min by {travel.mode} to get there · leave by {formatTime(minToTime(startMin(next!) - travel.minutes))}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text style={[type.body, { color: colors.subtle }]}>Nothing else scheduled today — free time! 🌿</Text>
      )}
      <View style={[styles.row, { marginTop: 16 }]}>
        <Ionicons name={level === 'fits' ? 'checkmark-circle-outline' : 'alert-circle-outline'} size={18} color={level === 'fits' ? colors.success : colors.warning} style={{ marginRight: 8 }} />
        <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>
          Your share today: {formatCents(spentToday)}
          {data.comfort && data.comfort.publishedCount > 0 ? ` · zone ${TIERS[data.comfort.minTier].label}` : ''}
          {level === 'stretches' ? ' — above the group’s comfort zone' : level === 'overYourCap' ? ' — over your private cap' : ''}
        </Text>
      </View>
    </StageCard>
  );
}

function TimelineRow({ label, item, onPress }: { label: string; item: TripData['items'][number]; onPress: () => void }) {
  const { colors, type } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${item.title} at ${formatTime(item.startTime!)}`} style={[styles.row, { backgroundColor: colors.surfaceRaised, borderRadius: 18, padding: 12 }]}>
      <CardArt category={item.kind === 'food' ? 'food' : 'activity'} emoji={item.emoji} size={44} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={[type.caption, { color: colors.accentText }]}>
          {label} · {formatTime(item.startTime!)} · {formatDuration(item.durationMin)}
        </Text>
        <Text style={[type.h3, { color: colors.text }]} numberOfLines={1}>
          {item.title}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
    </PressableScale>
  );
}

function RememberCard({ data, navigation }: { data: TripData; navigation: Nav }) {
  const { colors, type } = useTheme();
  const today = isoFromEpoch(useNow(60_000));
  const transfers = useMemo(() => settleUp(netBalances(data.expenses, data.payments, data.memberUids)), [data]);
  const burn = burnStatus(data.trip, today);
  const photos = data.posts.filter((p) => p.coverKey || p.thumbBase64).slice(0, 4);
  return (
    <StageCard
      title="Remember · relive it"
      primary={<PrimaryButton label="Share recap" icon="logo-instagram" variant="accent" onPress={() => navigation.navigate('Recap', { tripId: data.trip.id })} />}
      secondary={
        <>
          <PrimaryButton label="Story Board" icon="images-outline" variant="secondary" size="md" style={styles.stageBtn} onPress={() => navigation.navigate('StoryBoard', { tripId: data.trip.id })} />
          <PrimaryButton label="Settle up" icon="receipt-outline" variant="secondary" size="md" style={styles.stageBtn} onPress={() => navigation.navigate('SettleUp', { tripId: data.trip.id })} />
        </>
      }
    >
      {photos.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          {photos.map((p) => (
            <Image
              key={p.id}
              source={p.thumbBase64 ? { uri: `data:image/jpeg;base64,${p.thumbBase64}` } : covers[p.coverKey!]}
              style={{ flex: 1, height: 84, borderRadius: 14 }}
              contentFit="cover"
              accessibilityLabel={p.caption ?? 'Trip photo'}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.row}>
        <Stat label="memories" value={String(data.posts.length)} />
        <Stat label={transfers.length === 1 ? 'payment left' : 'payments left'} value={String(transfers.length)} />
      </View>
      <View style={[styles.row, { marginTop: 12 }]}>
        <Ionicons name="flame-outline" size={18} color={colors.warning} style={{ marginRight: 8 }} />
        <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>Trip Burn: {burnCopy(burn)}</Text>
      </View>
      <Text style={[type.caption, { color: colors.subtle, marginTop: 4 }]}>Trip ended {relativeDays(today, data.trip.endDate)}.</Text>
    </StageCard>
  );
}

/* ───────────────────────────── Getting there ───────────────────────────── */

/**
 * Travel & stay: one card, two rows. The flights row shows the trip's flights if any are on the plan,
 * otherwise an invitation to search; the stay row does the same for where the crew is sleeping.
 * Each row is its own button and opens that search.
 */
function TravelCard({ data, navigation }: { data: TripData; navigation: Nav }) {
  const { colors } = useTheme();
  return (
    <>
      <SectionTitle title="Travel & stay" />
      <Card padded={false}>
        <FlightsRow data={data} navigation={navigation} />
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: 16 }} />
        <StayRow data={data} navigation={navigation} />
      </Card>
    </>
  );
}

function FlightsRow({ data, navigation }: { data: TripData; navigation: Nav }) {
  const { colors, type, spacing } = useTheme();
  const flights = data.items
    .filter((i) => isFlight(i) && i.status !== 'cancelled' && i.day && i.startTime)
    .sort((a, b) => `${a.day} ${a.startTime}`.localeCompare(`${b.day} ${b.startTime}`));
  const first = flights[0];
  const info = first?.details?.flight;
  return (
    <PressableScale
      style={{ padding: spacing.card }}
      accessibilityRole="button"
      onPress={() => navigation.navigate('Book', { tripId: data.trip.id, tab: 'Flights' })}
      accessibilityLabel={first ? `${first.title}, ${first.status}. ${flights.length > 1 ? `${flights.length} flights on the plan. ` : ''}Search flights.` : 'No flights yet. Search flights.'}
    >
      <View style={styles.row}>
        <View style={[styles.stayIcon, { backgroundColor: colors.surfaceRaised }]}>
          <Ionicons name="airplane" size={20} color={colors.text} />
        </View>
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Text style={[type.h3, { color: colors.text }]} numberOfLines={2}>
            {first ? first.title : 'Find flights'}
          </Text>
          <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]} numberOfLines={2}>
            {first && first.day && first.startTime
              ? `${formatDay(first.day)} · ${formatTime(first.startTime)}${info ? ` · ${info.airline}` : ''}${flights.length > 1 ? ` · +${flights.length - 1} more` : ''}`
              : `From your city to ${data.trip.destination.split(',')[0]}`}
          </Text>
        </View>
        <GoPill label={first ? 'Browse' : 'Search'} />
      </View>
    </PressableScale>
  );
}

/** Where the crew is sleeping: the booked or proposed stay, otherwise an invitation to search stays on the map. */
function StayRow({ data, navigation }: { data: TripData; navigation: Nav }) {
  const { colors, type, spacing } = useTheme();
  const stays = data.items.filter((i) => i.kind === 'lodging' && i.status !== 'cancelled');
  const first = stays[0];
  const nights = first?.day && first.endDay ? Math.max(1, diffDays(first.day, first.endDay)) : null;
  return (
    <PressableScale
      style={{ padding: spacing.card }}
      accessibilityRole="button"
      onPress={() => navigation.navigate('Book', { tripId: data.trip.id, tab: 'Stays' })}
      accessibilityLabel={first ? `Stay: ${first.title}, ${first.status}. Find another stay on the map.` : 'No stay yet. Find hotels and rentals on the map.'}
    >
      <View style={styles.row}>
        <View style={[styles.stayIcon, { backgroundColor: colors.surfaceRaised }]}>
          <Ionicons name={first ? 'bed' : 'map-outline'} size={20} color={colors.text} />
        </View>
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Text style={[type.h3, { color: colors.text }]} numberOfLines={2}>
            {first ? first.title : 'Find a stay'}
          </Text>
          <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]} numberOfLines={2}>
            {first
              ? `${first.status === 'proposed' ? 'Proposed' : 'Confirmed'}${nights ? ` · ${nights} ${nights === 1 ? 'night' : 'nights'}` : ''}${stays.length > 1 ? ` · +${stays.length - 1} more` : ''}`
              : 'Hotels and rentals on a map'}
          </Text>
        </View>
        <GoPill label={first ? 'Browse' : 'Search'} />
      </View>
    </PressableScale>
  );
}

/* ───────────────────────────── Bits ───────────────────────────── */

/** The row's call to action: a 'Browse'/'Search' pill, or just a chevron when large text needs the room. */
function GoPill({ label }: { label: string }) {
  const { colors, type, textScale } = useTheme();
  if (textScale > 1.1) return <Ionicons name="chevron-forward" size={20} color={colors.subtle} />;
  return (
    <View style={[styles.stayGo, { backgroundColor: colors.primary }]}>
      <Text style={[type.label, { color: colors.onPrimary }]}>{label}</Text>
    </View>
  );
}

function DecisionRow({ entry, onPress }: { entry: DecisionEntry; onPress: () => void }) {
  const { colors, type } = useTheme();
  return (
    <Card onPress={onPress} style={{ marginBottom: 12 }} accessibilityLabel={`${entry.decision.title}. Open decision.`}>
      <Text style={[type.h3, { color: colors.text, marginBottom: 8 }]}>{entry.decision.title}</Text>
      <CountdownPill entry={entry} />
    </Card>
  );
}

function InviteCard({ code, name }: { code: string; name: string }) {
  const { colors, type, textScale } = useTheme();
  const roomy = textScale <= 1.1;
  const hint = 'Opens WhatsApp or X with the invite ready to send.';
  const message = inviteMessage(name, formatInviteCode(code));
  const share = () => {
    void Share.share({ message });
  };
  const sendTo = async (target: SocialTarget) => {
    try {
      await shareToSocialApp(target, message, target === 'x' ? ['TogetherWeGo'] : []);
      haptic.tap();
    } catch (e) {
      toast(errorMessage(e));
    }
  };
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    haptic.success();
    toast('Invite code copied');
  };
  const copyAndShare = (
    <>
      <IconButton icon="copy-outline" accessibilityLabel="Copy invite code" onPress={copy} />
      <View style={{ width: roomy ? 10 : 0 }} />
      <IconButton icon="share-social-outline" accessibilityLabel="Share invite with any app (SMS, Instagram DM…)" onPress={share} variant="accent" />
    </>
  );
  return (
    <Card style={{ marginTop: 16 }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={[type.overline, { color: colors.subtle }]}>Invite code</Text>
          <Text accessibilityLabel={`Invite code ${code.split('').join(' ')}`} style={[type.display, { color: colors.text, letterSpacing: roomy ? 3 : 1, marginTop: 4 }]}>
            {formatInviteCode(code)}
          </Text>
        </View>
        {roomy ? copyAndShare : null}
      </View>
      {/* With large text the code gets the full width, and every button moves to one row beneath it. */}
      <View style={[styles.row, { marginTop: 12, gap: 10 }]}>
        {roomy ? null : copyAndShare}
        <IconButton icon="logo-whatsapp" accessibilityLabel="Send the invite in WhatsApp" onPress={() => void sendTo('whatsapp')} />
        <IconButton icon="logo-x" accessibilityLabel="Post the invite on X" onPress={() => void sendTo('x')} />
        {roomy ? <Text style={[type.caption, { color: colors.subtle, flex: 1 }]}>{hint}</Text> : null}
      </View>
      {roomy ? null : <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>{hint}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  // Side by side when both fit on one line (wider phones); stacked full-width otherwise, so labels never wrap.
  stageBtn: { flexGrow: 1, flexBasis: 160 },
  stayIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stayGo: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16 },
  heroText: { position: 'absolute', left: 24, right: 24, bottom: 148 },
  caps: { textTransform: 'uppercase', marginTop: 2 },
  crewWrap: { position: 'absolute', left: 16, right: 16, bottom: 48 },
  crew: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 20, borderWidth: 1 },
  when: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  credit: { position: 'absolute', right: 16, bottom: 40, color: 'rgba(255,255,255,0.8)' },
  sheet: { marginTop: -32, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 24, paddingTop: 24 },
  plan: { width: 250, padding: 8, paddingBottom: 12, borderRadius: 28 },
  planGo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
