import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, { FadeIn } from 'react-native-reanimated';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Card } from '@/components/Card';
import { ClipboardLinkBanner } from '@/components/ClipboardLinkBanner';
import { CountdownPill } from '@/components/CountdownPill';
import { Dashes } from '@/components/Dashes';
import { DayStrip } from '@/components/DayStrip';
import { InlineError } from '@/components/InlineError';
import { ItemThumb } from '@/components/ItemThumb';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen, SectionTitle } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { BandButton, NoTripState, TripBand } from '@/components/TripSwitcher';
import { useDoc, useNow } from '@/data/hooks';
import { paths } from '@/data/paths';
import { stretchLevel } from '@/logic/comfortZone';
import { profileChips } from '@/logic/copilot';
import { clockOf, daysInRange, diffDays, formatDuration, formatTime, isoFromEpoch, minToTime, weekday } from '@/logic/dates';
import { deckProgress } from '@/logic/deckBuilder';
import { estimateTravel } from '@/logic/geo';
import { itemParticipants, perHeadCents } from '@/logic/ghostPrevention';
import { formatCents } from '@/logic/money';
import { conflictsFor, conflictText, NeedSummary } from '@/logic/needs';
import { flightClashes } from '@/logic/flightBooking';
import { dayShift } from '@/logic/flightSearch';
import { endMin, findIssues, isFlight, isSequenced, itemsForDay, ScheduledItem } from '@/logic/schedule';
import type { RootStackParamList, TabParamList } from '@/navigation/types';
import type { CopilotSession } from '@/services/copilotService';
import { useAuthStore } from '@/stores/authStore';
import { tripCover } from '@/theme/images';
import { DURATION, EASE } from '@/theme/motion';
import { features } from '@/config/features';
import { useTheme } from '@/theme/theme';
import { DecisionEntry, TripData, useDecisions, useNeedsSummary, useTripData } from '@/viewmodels/useTripData';
import { tripCenter } from '@/viewmodels/useStaySearch';
import { useCurrentTrip } from '@/viewmodels/useTrips';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Tab = 'schedule' | 'copilot' | 'deck';

const TABS: { id: Tab; label: string }[] = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'copilot', label: 'Atlas AI' },
  { id: 'deck', label: 'Group deck' },
];

/**
 * Plan — a round button, the trip's name and dates centred, then three sections: the day-by-day
 * schedule (date pills and one card per plan), Atlas AI to draft the days, and the group deck.
 */
export default function PlanScreen() {
  useScreenTips('plan');
  const navigation = useNavigation<Nav>();
  const current = useCurrentTrip();
  const data = useTripData(current?.trip.id ?? null);
  const decisions = useDecisions(data);
  const needs = useNeedsSummary(data);
  const [tab, setTab] = useState<Tab>('schedule');
  // Atlas AI sends people here to see the days it just planned.
  const show = useRoute<RouteProp<TabParamList, 'Plan'>>().params;
  const [shownAt, setShownAt] = useState<number | undefined>(undefined);
  if (show && show.at !== shownAt) {
    setShownAt(show.at);
    setTab('schedule');
  }

  return (
    <Screen tabInset edges={[]}>
      <TripBand
        title="Plan"
        current={current}
        right={data ? <BandButton icon="add" accessibilityLabel="Add to the itinerary" onPress={() => navigation.navigate('ItemEditor', { tripId: data.trip.id })} /> : undefined}
      />
      {!current || !data ? (
        <NoTripState what="Atlas AI and your itinerary" />
      ) : (
        <>
          <Segmented accessibilityLabel="Plan sections" value={tab} onChange={setTab} options={TABS} />
          <ClipboardLinkBanner onImport={(url) => navigation.navigate('AddCard', { tripId: data.trip.id, mode: 'link', url })} />
          {tab === 'schedule' ? <Schedule key={shownAt} openOn={show?.day} data={data} decisions={decisions} needs={needs} onCopilot={() => setTab('copilot')} /> : null}
          {tab === 'copilot' ? <CopilotPanel data={data} onSchedule={() => setTab('schedule')} /> : null}
          {tab === 'deck' ? <DeckPanel data={data} decisions={decisions} /> : null}
        </>
      )}
    </Screen>
  );
}

/* ───────────────────────────── Schedule ───────────────────────────── */

const KIND: Record<ScheduledItem['kind'], { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  activity: { label: 'Activity', icon: 'compass-outline' },
  food: { label: 'Food', icon: 'restaurant-outline' },
  lodging: { label: 'Stay', icon: 'bed-outline' },
  transport: { label: 'Transport', icon: 'bus-outline' },
  free: { label: 'Free time', icon: 'leaf-outline' },
};

/**
 * One day at a time: a row of date pills picks the day, then each plan is a card — start and end
 * times, a dotted line with the plan's icon between them, then its name beside the per-person cost.
 */
function Schedule({ openOn, data, decisions, needs, onCopilot }: { openOn?: string; data: TripData; decisions: Map<string, DecisionEntry>; needs: NeedSummary[]; onCopilot: () => void }) {
  const navigation = useNavigation<Nav>();
  const { colors, type } = useTheme();
  const now = useNow(60_000);
  const today = isoFromEpoch(now);
  const nowClock = clockOf(now);
  const { trip } = data;
  const days = daysInRange(trip.startDate, trip.endDate);
  const issues = useMemo(() => findIssues(data.items), [data.items]);
  // Plans the people on a flight can't make: before it lands, or after the flight home leaves.
  const center = useMemo(() => tripCenter(data.trip, data.items), [data.trip, data.items]);
  const clashes = useMemo(() => flightClashes(data.items, center), [data.items, center]);
  const firstBusy = days.find((d) => itemsForDay(data.items, d).length > 0);
  const [picked, setPicked] = useState<string>(openOn ?? (today >= trip.startDate && today <= trip.endDate ? today : (firstBusy ?? trip.startDate)));
  // Switching trips (or editing the dates) can leave the picked day outside the trip.
  const day = days.includes(picked) ? picked : (firstBusy ?? trip.startDate);
  const items = itemsForDay(data.items, day);
  const stays = items.filter((i) => i.kind === 'lodging');
  const plans = items.filter((i) => i.kind !== 'lodging');
  const isToday = day === today;
  const dayIssues = issues.filter((x) => x.day === day).length;

  return (
    <Animated.View entering={FadeIn.duration(DURATION.base).easing(EASE)}>
      <View style={{ marginTop: 16 }}>
        <TourTarget id="plan.days">
          <DayStrip start={trip.startDate} end={trip.endDate} value={day} onChange={setPicked} today={today} />
        </TourTarget>
      </View>

      <View style={styles.dayHead}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text accessibilityRole="header" style={[type.h2, { color: colors.text }]} numberOfLines={1}>
            Day {days.indexOf(day) + 1} · {weekday(day)}
          </Text>
          <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>
            {plans.length} {plans.length === 1 ? 'plan' : 'plans'}
            {isToday ? ' · Today' : ''}
          </Text>
        </View>
        <TourTarget id="plan.add">
        <PressableScale
          onPress={() => navigation.navigate('ItemEditor', { tripId: trip.id, day })}
          scaleTo={0.95}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Add a plan to this day"
          style={[styles.headBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Ionicons name="add" size={16} color={colors.text} style={{ marginRight: 4 }} />
          <Text style={[type.label, { color: colors.text }]}>Add plan</Text>
        </PressableScale>
        </TourTarget>
      </View>

      {issues.length > 0 ? (
        <InlineError
          message={
            dayIssues > 0
              ? `${dayIssues} schedule ${dayIssues === 1 ? 'conflict' : 'conflicts'} on this day — look for the red tickets.`
              : `${issues.length} schedule ${issues.length === 1 ? 'conflict' : 'conflicts'} on other days of the trip.`
          }
        />
      ) : null}

      <Animated.View key={day} entering={FadeIn.duration(DURATION.fast).easing(EASE)}>
        {features.booking && stays.length === 0 && !data.items.some((i) => i.kind === 'lodging' && i.status !== 'cancelled' && i.day != null && i.day <= day && (i.endDay ?? i.day) > day) ? (
          <PressableScale
            onPress={() => navigation.navigate('Book', { tripId: trip.id, tab: 'Stays' })}
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel="No stay for this night. Find hotels and rentals on the map."
            style={[styles.free, { borderColor: colors.outline }]}
          >
            <Ionicons name="bed-outline" size={20} color={colors.subtle} style={{ marginRight: 12 }} />
            <Text style={[type.body, { color: colors.subtle, flex: 1 }]}>No stay for tonight yet</Text>
            <Text style={[type.label, { color: colors.text }]}>Find a stay</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.text} style={{ marginLeft: 4 }} />
          </PressableScale>
        ) : null}
        {stays.map((stay) => (
          <StayRow key={stay.id} item={stay} data={data} onPress={() => navigation.navigate('ItemDetail', { tripId: trip.id, itemId: stay.id })} />
        ))}

        {plans.length === 0 ? (
          <View style={[styles.free, { borderColor: colors.outline }]}>
            <Ionicons name="leaf-outline" size={20} color={colors.subtle} style={{ marginRight: 12 }} />
            <Text style={[type.body, { color: colors.subtle, flex: 1 }]}>Nothing planned yet — a free day to wander.</Text>
          </View>
        ) : null}

        {plans.map((item, n) => {
          const idx = items.indexOf(item);
          const prev = items.slice(0, idx).filter((p) => isSequenced(p)).pop();
          const ticket = (
            <PlanTicket
              key={item.id}
              item={item}
              prev={prev && isSequenced(item) ? prev : undefined}
              data={data}
              decision={item.decisionId ? decisions.get(item.decisionId) : undefined}
              issue={issues.find((x) => x.itemId === item.id && x.day === day)?.message}
              clash={
                isFlight(item)
                  ? (() => {
                      const n = [...clashes.values()].filter((fl) => fl.id === item.id).length;
                      return n ? `✈ ${n} ${n === 1 ? 'plan clashes' : 'plans clash'} with this flight — whoever’s on it can’t be there.` : undefined;
                    })()
                  : clashes.get(item.id)
                    ? `✈ Clashes with ${clashes.get(item.id)!.title} (${clashes.get(item.id)!.details?.flight?.number ?? 'flight'}) — whoever’s on it can’t be here.`
                    : undefined
              }
              needs={needs}
              isNow={isToday && nowClock >= item.startTime && nowClock < minToTime(endMin(item))}
              onPress={() => navigation.navigate('ItemDetail', { tripId: trip.id, itemId: item.id })}
            />
          );
          return n === 0 ? (
            <TourTarget key={item.id} id="plan.item">
              {ticket}
            </TourTarget>
          ) : (
            ticket
          );
        })}
      </Animated.View>

      {plans.length < 2 ? <PrimaryButton label="Ask Atlas AI to fill this day" icon="sparkles" size="md" variant="secondary" style={{ marginTop: 4 }} onPress={onCopilot} /> : null}

      <IdeasRow data={data} />

      <PrimaryButton label="Plan my days with Atlas AI" trailingIcon="sparkles" onPress={onCopilot} style={{ marginTop: 24 }} />
      <PrimaryButton label="Import a flight or hotel booking" icon="mail-open-outline" variant="secondary" size="md" onPress={() => navigation.navigate('ImportBooking', { tripId: trip.id })} style={{ marginTop: 12 }} />
      <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Paste a confirmation email, or pick a screenshot or PDF — Atlas puts it on the plan.</Text>
    </Animated.View>
  );
}

function StayRow({ item, data, onPress }: { item: ScheduledItem; data: TripData; onPress: () => void }) {
  const { colors, type, highContrast } = useTheme();
  const nights = item.endDay ? Math.max(1, diffDays(item.day, item.endDay)) : 1;
  const perHead = Math.round(perHeadCents(item, itemParticipants(item, data.memberUids).length) / nights);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`Stay: ${item.title}. ${nights} ${nights === 1 ? 'night' : 'nights'}.`}
      style={[styles.stay, { backgroundColor: colors.tile, borderColor: highContrast ? colors.outline : colors.glassBorder }]}
    >
      <View style={[styles.stayIcon, { backgroundColor: colors.surface }]}>
        <Ionicons name="bed-outline" size={18} color={colors.text} />
      </View>
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text style={[type.h3, { color: colors.text }]} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]} numberOfLines={1}>
          {nights} {nights === 1 ? 'night' : 'nights'}
          {item.location?.name ? ` • ${item.location.name}` : ''}
          {perHead > 0 ? ` • ${formatCents(perHead, { whole: true })}/night` : ''}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
    </PressableScale>
  );
}

/**
 * One plan, laid out like a journey: start time on the left and end time on the right, a dotted
 * line between them with the plan's icon in the middle and its length underneath, then the plan's
 * name and status beside what it costs each person.
 */
function PlanTicket({
  item,
  prev,
  data,
  decision,
  issue,
  clash,
  needs,
  isNow,
  onPress,
}: {
  item: ScheduledItem;
  prev?: ScheduledItem;
  data: TripData;
  decision?: DecisionEntry;
  issue?: string;
  /** A clash with a flight (see logic/flightBooking), already worded. */
  clash?: string;
  needs: NeedSummary[];
  isNow: boolean;
  onPress: () => void;
}) {
  const { colors, type, highContrast } = useTheme();
  const participants = itemParticipants(item, data.memberUids, decision?.view);
  const perHead = perHeadCents(item, participants.length);
  const conflicts = conflictsFor(item.tags, needs);
  const stretch = stretchLevel(perHead, data.comfort);
  const travel = prev ? estimateTravel(prev.location, item.location, item.travelMode) : null;
  const start = formatTime(item.startTime);
  const kind = KIND[item.kind];
  // A flight keeps its own landing time (it can be the next day, in another time zone) and route.
  const fl = isFlight(item) ? item.details?.flight : undefined;
  const shift = fl ? dayShift(item.day, fl.arriveDay) : 0;
  const end = fl ? `${formatTime(fl.arriveTime)}${shift > 0 ? ` +${shift}` : shift < 0 ? ` −${-shift}` : ''}` : formatTime(minToTime(endMin(item)));
  const startPlace = fl ? (fl.fromCode ?? fl.fromCity) : (item.location?.name ?? 'Start');
  const endPlace = fl ? (fl.toCode ?? fl.toCity) : kind.label;
  const middle = fl ? `${formatDuration(item.durationMin)} • ${fl.stops === 0 ? 'Nonstop' : `${fl.stops} ${fl.stops === 1 ? 'stop' : 'stops'}${fl.via.length ? ` · ${fl.via.join(', ')}` : ''}`}` : formatDuration(item.durationMin);
  const status = issue ? 'Schedule conflict' : isNow ? 'Happening now' : item.status === 'proposed' ? 'Proposed · not confirmed yet' : item.tags.includes('copilot') ? 'Confirmed · Atlas AI pick' : 'Confirmed';
  const statusColor = issue ? colors.danger : item.status === 'proposed' && !isNow ? colors.warning : colors.subtle;

  return (
    <>
      {travel && travel.minutes > 0 ? (
        <View style={styles.hop}>
          <Ionicons name={travel.mode === 'walk' ? 'walk-outline' : 'subway-outline'} size={14} color={colors.subtle} style={{ marginRight: 8 }} />
          <Text style={[type.caption, { color: colors.subtle }]}>~{travel.minutes} min from the last stop</Text>
        </View>
      ) : null}
      <PressableScale
        onPress={onPress}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${start} – ${end}: ${item.title}. ${item.status === 'proposed' ? 'Proposed. ' : ''}${issue ? `Problem: ${issue} ` : ''}${clash ? clash.replace('✈ ', '') : ''}`}
        style={[
          styles.ticket,
          {
            backgroundColor: colors.tile,
            borderColor: issue ? colors.danger : isNow ? colors.primary : highContrast ? colors.outline : colors.glassBorder,
            borderWidth: issue || isNow || highContrast ? 1.5 : 1,
          },
        ]}
      >
        {/* What it is leads: the activity and its price, then its status. */}
        <View style={[styles.spread, { alignItems: 'flex-start' }]}>
          <Text style={[type.h3, { color: colors.onTile, flex: 1, marginRight: 12 }]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={[type.h3, { color: colors.onTile }]}>{perHead > 0 ? formatCents(perHead, { whole: true }) : 'Free'}</Text>
        </View>
        <View style={[styles.spread, { marginTop: 2 }]}>
          <Text style={[type.caption, { color: statusColor, flex: 1, marginRight: 12 }]} numberOfLines={2}>
            {fl ? `${fl.number} · ${status}` : status}
          </Text>
          <Text style={[type.caption, { color: colors.subtle }]}>{perHead > 0 ? 'Per person' : 'No cost'}</Text>
        </View>

        {/* When and where: a small route from start to end. */}
        <View style={[styles.row, { marginTop: 16 }]}>
          <View style={[styles.stopFull, { backgroundColor: colors.onTile }]} />
          <Dashes color={colors.muted} style={{ flex: 1, marginHorizontal: 4 }} />
          <View style={[styles.routeIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name={fl ? 'airplane' : kind.icon} size={14} color={colors.text} />
          </View>
          <Dashes color={colors.muted} style={{ flex: 1, marginHorizontal: 4 }} />
          <View style={[styles.stop, { borderColor: colors.muted }]} />
        </View>
        <Text style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 4 }]}>{middle}</Text>
        <View style={[styles.spread, { marginTop: 4, alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={[type.label, { color: colors.onTile }]}>{start}</Text>
            <Text style={[type.caption, { color: colors.subtle }]} numberOfLines={1}>
              {startPlace}
            </Text>
          </View>
          <View style={{ flex: 1, marginLeft: 8, alignItems: 'flex-end' }}>
            <Text style={[type.label, { color: colors.onTile }]}>{end}</Text>
            <Text style={[type.caption, { color: colors.subtle, textAlign: 'right' }]} numberOfLines={1}>
              {endPlace}
            </Text>
          </View>
        </View>

        {issue ? <Text style={[type.caption, { color: colors.danger, marginTop: 8 }]}>{issue}</Text> : null}
        {clash ? <Text style={[type.caption, { color: colors.warning, marginTop: 8 }]}>{clash}</Text> : null}
        {decision && decision.view.state !== 'locked' ? (
          <View style={{ marginTop: 8 }}>
            <CountdownPill entry={decision} compact />
          </View>
        ) : null}
        {conflicts.length > 0 ? <Text style={[type.caption, { color: colors.warning, marginTop: 8 }]}>⚠ {conflictText(conflicts[0])}</Text> : null}
        {stretch === 'stretches' && !fl ? <Text style={[type.caption, { color: colors.warning, marginTop: 8 }]}>$ Stretches the group’s comfort zone</Text> : null}
      </PressableScale>
    </>
  );
}

function IdeasRow({ data }: { data: TripData }) {
  const navigation = useNavigation<Nav>();
  const { colors, type, isDark, shadows } = useTheme();
  const ideas = data.items.filter((i) => i.status === 'proposed' && i.day == null);
  if (ideas.length === 0) return null;
  return (
    <>
      <SectionTitle title={`Ideas to schedule · ${ideas.length}`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24, marginVertical: -12 }} contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 12, gap: 12 }}>
        {ideas.map((i) => (
          <PressableScale
            key={i.id}
            onPress={() => navigation.navigate('ItemEditor', { tripId: data.trip.id, itemId: i.id })}
            scaleTo={0.96}
            accessibilityRole="button"
            accessibilityLabel={`${i.title}. Unscheduled idea. Tap to give it a day and time.`}
            style={[styles.idea, { backgroundColor: colors.surface, boxShadow: isDark ? undefined : shadows.soft }]}
          >
            <ItemThumb item={i} cards={data.cards} width="100%" height={96} radius={18} />
            <Text style={[type.label, { color: colors.text, marginTop: 12, marginHorizontal: 4 }]} numberOfLines={2}>
              {i.title}
            </Text>
            <Text style={[type.caption, { color: colors.text, marginTop: 4, marginHorizontal: 4, textDecorationLine: 'underline' }]}>Schedule it</Text>
          </PressableScale>
        ))}
      </ScrollView>
    </>
  );
}

/* ───────────────────────────── Atlas AI ───────────────────────────── */

function CopilotPanel({ data, onSchedule }: { data: TripData; onSchedule: () => void }) {
  const navigation = useNavigation<Nav>();
  const { colors, type } = useTheme();
  const uid = useAuthStore((s) => s.user?.uid ?? '');
  const session = useDoc<CopilotSession>(paths.local(`copilot/${uid.replace(/[^A-Za-z0-9_-]/g, '_')}_${data.trip.id}`));
  const stops = session ? session.plan.reduce((n, d) => n + d.stops.length, 0) : 0;
  const place = data.trip.place?.name ?? data.trip.destination.split(',')[0];

  return (
    <Animated.View entering={FadeIn.duration(DURATION.base).easing(EASE)}>
      <View style={styles.hero}>
        <Image source={tripCover(data.trip)} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
        <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.85)']} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.heroBadge}>
          <Ionicons name="sparkles" size={14} color="#111214" style={{ marginRight: 8 }} />
          <Text style={[type.label, { color: '#111214' }]}>Atlas AI · on-device</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Text style={[type.h1, { color: '#fff' }]}>{!session ? `What’s your dream ${place} trip?` : session.appliedAt ? 'Your days are planned' : stops > 0 ? 'Your plan is ready to add' : 'Your days look full'}</Text>
        <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.88)', marginTop: 8 }]}>
          {session ? (session.appliedAt ? `Atlas AI’s ${stops} stops are ${data.isOrganizer ? 'on your itinerary' : 'proposed to the crew'}. Redo it any time for fresh ideas.` : stops > 0 ? `${stops} stops drafted from your answers. Check them, then add them to your itinerary.` : 'Atlas AI couldn’t fit new stops around your plans. Redo it with different answers, or free up a day.') : 'Describe it (tap the mic on your keyboard) or take a 60-second quiz. Atlas AI drafts every day — privately, on your phone.'}
        </Text>
        {session ? (
          <View style={styles.heroChips}>
            {profileChips(session.profile)
              .slice(0, 4)
              .map((c) => (
                <View key={c.label} style={styles.heroChip}>
                  <Text style={[type.caption, { color: '#fff' }]}>
                    {c.emoji} {c.label}
                  </Text>
                </View>
              ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
          {session ? (
            <>
              <PrimaryButton label={session.appliedAt ? 'See itinerary' : 'Check and add'} icon="calendar" variant="light" size="md" style={{ flex: 1 }} onPress={() => session.appliedAt ? onSchedule() : navigation.navigate('Copilot', { tripId: data.trip.id, mode: 'review' })} />
              <PrimaryButton label="Redo" icon="refresh" variant="light" size="md" style={styles.glassBtn} onPress={() => navigation.navigate('Copilot', { tripId: data.trip.id, mode: 'voice' })} />
            </>
          ) : (
            <>
              <PrimaryButton label="Describe it" icon="mic" variant="light" size="md" style={{ flex: 1 }} onPress={() => navigation.navigate('Copilot', { tripId: data.trip.id, mode: 'voice' })} />
              <PrimaryButton label="Quiz" icon="list" variant="light" size="md" style={styles.glassBtn} onPress={() => navigation.navigate('Copilot', { tripId: data.trip.id, mode: 'quiz' })} />
            </>
          )}
        </View>
      </View>

      <SectionTitle title="How Atlas AI plans" />
      <Card>
        {[
          { icon: 'chatbubble-ellipses-outline' as const, title: 'Understands you', body: '“Chill food trip, no museums, grandma’s coming” becomes interests, pace, budget and needs.' },
          { icon: 'podium-outline' as const, title: 'Ranks real places', body: 'Deck cards, famous sights nearby and local ideas — what the crew swiped counts.' },
          { icon: 'git-branch-outline' as const, title: 'Builds the days', body: 'Morning, afternoon and evening stops inside your budget, with travel time checked.' },
        ].map((s, i) => (
          <View key={s.title} style={[styles.howRow, i > 0 && { marginTop: 16 }]}>
            <View style={[styles.howIcon, { backgroundColor: colors.surfaceRaised }]}>
              <Ionicons name={s.icon} size={18} color={colors.text} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[type.h3, { color: colors.text }]}>{s.title}</Text>
              <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>{s.body}</Text>
            </View>
          </View>
        ))}
      </Card>
    </Animated.View>
  );
}

/* ───────────────────────────── Group deck ───────────────────────────── */

function DeckPanel({ data, decisions }: { data: TripData; decisions: Map<string, DecisionEntry> }) {
  const navigation = useNavigation<Nav>();
  const { colors, type } = useTheme();
  const mine = deckProgress(data.cards, data.swipes, data.uid);
  const pics = data.cards.filter((c) => c.imageUrl).slice(0, 3);
  const deckDecisions = [...decisions.values()].filter((d) => d.decision.subject.type === 'deck' && d.view.state !== 'locked');
  const left = mine.total - mine.done;

  return (
    <Animated.View entering={FadeIn.duration(DURATION.base).easing(EASE)}>
      <Card style={{ marginTop: 24 }}>
        <View style={styles.howRow}>
          <ProgressRing ratio={mine.total ? mine.done / mine.total : 0} label={`${mine.done}/${mine.total}`} size={64} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[type.h3, { color: colors.text }]}>{left > 0 ? 'Swipe to Shape' : 'You’ve swiped everything'}</Text>
            <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>Private yes / no / must-do swipes. The crew only ever sees totals.</Text>
          </View>
        </View>
        {pics.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
            {pics.map((c) => (
              <Image key={c.id} source={{ uri: c.imageUrl! }} style={styles.deckPic} contentFit="cover" accessible={false} alt="" />
            ))}
          </View>
        ) : null}
        <View style={{ gap: 12, marginTop: 16 }}>
          {left > 0 ? <PrimaryButton label={`Swipe the deck · ${left} left`} trailingIcon="arrow-forward" onPress={() => navigation.navigate('Deck', { tripId: data.trip.id })} /> : null}
          <PrimaryButton label="See what the crew matched" variant={left > 0 ? 'secondary' : 'primary'} icon="podium-outline" onPress={() => navigation.navigate('GroupDeck', { tripId: data.trip.id })} />
        </View>
      </Card>

      {deckDecisions.map((d) => (
        <Card key={d.decision.id} style={{ marginTop: 12 }}>
          <Text style={[type.h3, { color: colors.text, marginBottom: 8 }]}>{d.decision.title}</Text>
          <CountdownPill entry={d} />
        </Card>
      ))}

      <SectionTitle title="Add to the deck" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <PrimaryButton label="A place" icon="add" variant="secondary" size="md" style={{ flex: 1 }} onPress={() => navigation.navigate('AddCard', { tripId: data.trip.id, mode: 'card' })} />
        <PrimaryButton label="From a link" icon="link-outline" variant="secondary" size="md" style={{ flex: 1 }} onPress={() => navigation.navigate('AddCard', { tripId: data.trip.id, mode: 'link' })} />
      </View>
      <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Paste a TikTok, Instagram, YouTube or web link — Atlas finds the place and makes it a card the crew can swipe on.</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayHead: { flexDirection: 'row', alignItems: 'center', marginTop: 24, marginBottom: 12 },
  headBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1 },
  ticket: { borderRadius: 24, padding: 16, marginBottom: 12 },
  stop: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  stopFull: { width: 8, height: 8, borderRadius: 4 },
  routeIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  hop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  stay: { flexDirection: 'row', alignItems: 'center', borderRadius: 24, borderWidth: 1, padding: 12, marginBottom: 12 },
  stayIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  free: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', padding: 16, marginBottom: 12 },
  idea: { width: 168, padding: 8, paddingBottom: 12, borderRadius: 24 },
  hero: { height: 380, borderRadius: 32, overflow: 'hidden', padding: 16, marginTop: 24, backgroundColor: '#26282D' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#fff', paddingHorizontal: 12, minHeight: 32, borderRadius: 16 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  heroChip: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  glassBtn: { flex: 0.75 },
  howRow: { flexDirection: 'row', alignItems: 'center' },
  howIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  deckPic: { flex: 1, height: 90, borderRadius: 18 },
});
