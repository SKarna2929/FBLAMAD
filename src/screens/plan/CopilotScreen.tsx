import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { AmbientBackground } from '@/components/AmbientBackground';
import { CardArt } from '@/components/CardArt';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar } from '@/components/Screen';
import { CATEGORY_INFO } from '@/data/catalog';
import { AvoidId, CREW_INFO, CrewType, DEFAULT_QUIZ, Energy, parsePrompt, planStops, profileChips, QuizAnswers } from '@/logic/copilot';
import { formatDay, formatDuration, formatTime, weekday } from '@/logic/dates';
import { TIERS } from '@/logic/comfortZone';
import { formatCents } from '@/logic/money';
import type { Category, ComfortTier, NeedFlag, TravelPace } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { applyPlan, CopilotSession, gatherCandidates, loadSession, replaceableItems, runCopilot, sendToDeck } from '@/services/copilotService';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { loadNeeds } from '@/services/needsService';
import { useProfileStore } from '@/stores/profileStore';
import { toast } from '@/stores/toastStore';
import { graphite } from '@/theme/colors';
import { DURATION, EASE, riseIn, slideIn } from '@/theme/motion';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { useConsensus, useDecisions, useTripData } from '@/viewmodels/useTripData';

type Phase = 'input' | 'thinking' | 'result';

const EXAMPLES = [
  'Chill trip, lots of street food and sunsets, nothing too pricey',
  'Packed days of museums and history, early starts, a nice dinner each night',
  'My grandma is coming, so easy walking, no late nights',
  'Beaches, hikes and one big night out with friends',
];

/**
 * Atlas AI — describe the trip (type or dictate with the keyboard's 🎙) or take a 60-second
 * quiz; the on-device engine drafts a day-by-day plan you can add to the itinerary or send to the
 * group deck. Nothing you type leaves your phone.
 */
export default function CopilotScreen({ navigation, route }: RootScreenProps<'Copilot'>) {
  useScreenTips('copilot');
  const { colors } = useTheme();
  const data = useTripData(route.params.tripId);
  const decisions = useDecisions(data, 60_000);
  const consensus = useConsensus(data, decisions);
  const vibes = useProfileStore((s) => s.profile?.vibes ?? []);
  const existing = useMemo(() => (route.params.mode === 'review' ? loadSessionSafe(route.params.tripId) : null), [route.params.mode, route.params.tripId]);
  const [mode, setMode] = useState<'voice' | 'quiz'>(route.params.mode === 'quiz' ? 'quiz' : existing?.mode ?? 'voice');
  const [phase, setPhase] = useState<Phase>(existing ? 'result' : 'input');
  const [prompt, setPrompt] = useState(existing?.prompt ?? '');
  const [quiz, setQuiz] = useState<QuizAnswers>(existing?.quiz ?? DEFAULT_QUIZ);
  const [session, setSession] = useState<CopilotSession | null>(existing);
  const [needs, setNeeds] = useState<NeedFlag[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadNeeds().then((n) => setNeeds(n.flags)).catch(() => undefined);
  }, []);

  if (!data) return null;

  const run = async (seed = 0) => {
    setError(null);
    setPhase('thinking');
    const started = Date.now();
    try {
      const candidates = await gatherCandidates(data.trip, data.cards);
      const statusMap = new Map((consensus?.results ?? []).map((r) => [r.card.id, r.status]));
      const s = runCopilot({
        trip: data.trip,
        mode,
        prompt: mode === 'voice' ? prompt : '',
        quiz: mode === 'quiz' ? quiz : null,
        candidates,
        existing: data.items,
        memberCount: data.memberUids.length,
        consensus: statusMap,
        vibes,
        needs,
        groupTier: data.comfort && data.comfort.publishedCount > 0 ? data.comfort.minTier : null,
        seed,
      });
      // Give the "thinking" moment a beat so it doesn't flash.
      await new Promise((r) => setTimeout(r, Math.max(0, 1300 - (Date.now() - started))));
      setSession(s);
      setPhase('result');
      haptic.success();
    } catch (e) {
      setError(errorMessage(e, 'Atlas AI couldn’t finish that plan. Try again.'));
      setPhase('input');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="center" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {phase === 'input' && mode === 'voice' ? (
          <VoiceInput prompt={prompt} onPrompt={setPrompt} onClose={() => navigation.goBack()} onQuiz={() => setMode('quiz')} onRun={() => run()} error={error} destination={data.trip.place?.name ?? data.trip.destination} />
        ) : null}
        {phase === 'input' && mode === 'quiz' ? <Quiz value={quiz} onChange={setQuiz} onClose={() => navigation.goBack()} onDone={() => run()} /> : null}
        {phase === 'thinking' ? <Thinking destination={data.trip.place?.name ?? data.trip.destination.split(',')[0]} /> : null}
        {phase === 'result' && session ? (
          <Result
            session={session}
            tripName={data.trip.name}
            isOrganizer={data.isOrganizer}
            replaces={!session.appliedAt && replaceableItems(data.items, data.uid).length > 0}
            onClose={() => navigation.goBack()}
            onShuffle={() => run(session.seed + 1)}
            onRestart={() => {
              setSession(null);
              setPhase('input');
            }}
            onApply={() => {
              const { added, skipped } = applyPlan(data.trip, session.plan, data.isOrganizer);
              haptic.success();
              toast(
                `${added} ${added === 1 ? 'plan' : 'plans'} ${data.isOrganizer ? 'added to' : 'proposed for'} the itinerary${skipped ? ` · ${skipped} no longer fit` : ''}.`,
                { tone: 'success' },
              );
              // Straight to the schedule, on the first day that was planned.
              const day = session.plan.find((d) => d.stops.length > 0)?.day ?? data.trip.startDate;
              navigation.popTo('Tabs', { screen: 'Plan', params: { day, at: Date.now() } });
            }}
            onDeck={(cards) => {
              const n = sendToDeck(data.trip, cards);
              haptic.success();
              toast(n ? `${n} new ${n === 1 ? 'card' : 'cards'} in the group deck — the crew can swipe now.` : 'Those are already in the group deck.', { tone: 'success' });
            }}
          />
        ) : null}
      </SafeAreaView>
    </View>
  );
}

function loadSessionSafe(tripId: string): CopilotSession | null {
  try {
    return loadSession(tripId);
  } catch {
    return null;
  }
}

/* ───────────────────────────── Describe (voice / type) ───────────────────────────── */

function VoiceInput({
  prompt,
  onPrompt,
  onClose,
  onQuiz,
  onRun,
  error,
  destination,
}: {
  prompt: string;
  onPrompt: (s: string) => void;
  onClose: () => void;
  onQuiz: () => void;
  onRun: () => void;
  error: string | null;
  destination: string;
}) {
  const { colors, type, radii } = useTheme();
  const heard = useMemo(() => parsePrompt(prompt).heard, [prompt]);
  return (
    <View style={{ flex: 1 }}>
      <Header
        onClose={onClose}
        right={
          <TourTarget id="copilot.quiz">
            <PrimaryButton label="Quiz" icon="list" variant="ghost" size="md" onPress={onQuiz} />
          </TourTarget>
        }
      />
      <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <CopilotBadge />
        <Text accessibilityRole="header" style={[type.hero, { color: colors.text, marginTop: 16 }]}>
          Describe your perfect {destination.split(',')[0]} trip.
        </Text>
        <Text style={[type.body, { color: colors.subtle, marginTop: 8 }]}>Talk like you would to a friend — what you love, your pace, your budget, who’s coming, anything to avoid.</Text>

        <TourTarget id="copilot.prompt">
        <View style={[styles.prompt, { backgroundColor: colors.glass, borderColor: colors.accent, borderRadius: radii.xl }]}>
          <TextInput
            value={prompt}
            onChangeText={onPrompt}
            placeholder="e.g. Chill trip with lots of street food and sunsets. No early mornings, and my grandma’s coming."
            placeholderTextColor={colors.subtle}
            multiline
            autoFocus
            maxLength={600}
            textAlignVertical="top"
            accessibilityLabel="Describe your trip"
            accessibilityHint="Type, or use the microphone on your keyboard to dictate"
            style={[type.body, { color: colors.text, minHeight: 150, outlineStyle: 'none' } as object]}
          />
          <View style={styles.micRow}>
            <View style={[styles.mic, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="mic" size={16} color={colors.accentText} />
            </View>
            <Text style={[type.caption, { color: colors.subtle, flex: 1, marginLeft: 8 }]}>To speak, tap the 🎙 microphone on your keyboard.</Text>
            <Text style={[type.caption, { color: colors.subtle }]}>{prompt.length}/600</Text>
          </View>
        </View>
        </TourTarget>

        {heard.length > 0 ? (
          <Animated.View entering={FadeIn.duration(DURATION.base).easing(EASE)} style={{ marginTop: 16 }} accessibilityLiveRegion="polite">
            <Text style={[type.overline, { color: colors.accentText, marginBottom: 8 }]}>Atlas AI heard</Text>
            <View style={styles.chips}>
              {heard.map((h) => (
                <View key={h.label} style={[styles.chip, { backgroundColor: colors.accentSoft }]}>
                  <Text style={[type.label, { color: colors.text }]}>
                    {h.emoji} {h.label}
                  </Text>
                </View>
              ))}
            </View>
          </Animated.View>
        ) : (
          <>
            <Text style={[type.overline, { color: colors.subtle, marginTop: 20, marginBottom: 8 }]}>Need inspiration?</Text>
            {EXAMPLES.map((e) => (
              <PressableScale key={e} onPress={() => onPrompt(e)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Use example: ${e}`} style={[styles.example, { borderColor: colors.border }]}>
                <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.accentText} style={{ marginRight: 12, marginTop: 2 }} />
                <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>“{e}”</Text>
              </PressableScale>
            ))}
          </>
        )}
        {error ? (
          <View style={{ marginTop: 12 }}>
            <InlineError message={error} />
          </View>
        ) : null}
      </TourScrollView>
      <CtaBar>
        <PrimaryButton label="Plan it" icon="sparkles" disabled={prompt.trim().length < 6} onPress={onRun} />
      </CtaBar>
    </View>
  );
}

function Header({ onClose, right }: { onClose: () => void; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 8 }}>
      <IconButton icon="close" accessibilityLabel="Close Atlas AI" onPress={onClose} size={44} />
      {right}
    </View>
  );
}

function CopilotBadge() {
  const { type } = useTheme();
  return (
    <LinearGradient colors={[graphite[0], graphite[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.badge}>
      <Ionicons name="sparkles" size={14} color="#fff" style={{ marginRight: 8 }} />
      <Text style={[type.label, { color: '#fff' }]}>Atlas AI · on-device</Text>
    </LinearGradient>
  );
}

/* ───────────────────────────── Quiz ───────────────────────────── */

interface Opt<T> {
  id: T;
  emoji: string;
  label: string;
  hint?: string;
}

const CREW_OPTS: Opt<CrewType>[] = (Object.keys(CREW_INFO) as CrewType[]).map((id) => ({ id, ...CREW_INFO[id] }));
const PACE_OPTS: Opt<TravelPace>[] = [
  { id: 'chill', emoji: '🐢', label: 'Chill', hint: '2–3 plans a day' },
  { id: 'balanced', emoji: '⚖️', label: 'Balanced', hint: 'A plan each half-day' },
  { id: 'packed', emoji: '⚡', label: 'Packed', hint: 'See it all' },
];
const BUDGET_OPTS: Opt<ComfortTier>[] = ([1, 2, 3, 4] as ComfortTier[]).map((t) => ({ id: t, emoji: TIERS[t].symbol, label: TIERS[t].label }));
const LOVE_OPTS: Opt<Category>[] = (['food', 'sight', 'nature', 'nightlife', 'shopping', 'activity', 'other'] as Category[]).map((c) => ({
  id: c,
  emoji: CATEGORY_INFO[c].emoji,
  label: c === 'other' ? 'Wellness' : c === 'sight' ? 'Culture & sights' : CATEGORY_INFO[c].label,
}));
const ENERGY_OPTS: Opt<Energy>[] = [
  { id: 'early', emoji: '🌅', label: 'Early bird', hint: 'Out the door by 8' },
  { id: 'balanced', emoji: '☀️', label: 'Flexible', hint: 'Mid-morning starts' },
  { id: 'night', emoji: '🌙', label: 'Night owl', hint: 'Late starts, late nights' },
];
const AVOID_OPTS: Opt<AvoidId>[] = [
  { id: 'stairs', emoji: '🪜', label: 'Stairs & long walks' },
  { id: 'late-night', emoji: '🌙', label: 'Late nights' },
  { id: 'alcohol', emoji: '🍷', label: 'Alcohol' },
  { id: 'seafood', emoji: '🦐', label: 'Seafood' },
  { id: 'hike', emoji: '🥾', label: 'Hiking' },
];

function Quiz({ value, onChange, onClose, onDone }: { value: QuizAnswers; onChange: (q: QuizAnswers) => void; onClose: () => void; onDone: () => void }) {
  const { colors, type } = useTheme();
  const [page, setPage] = useState(0);
  const total = 6;
  const next = () => (page + 1 < total ? setPage(page + 1) : onDone());
  const single = <T,>(set: (v: T) => QuizAnswers) => (v: T) => {
    onChange(set(v));
    haptic.select();
    setTimeout(next, 220);
  };

  const pages = [
    { title: 'Who’s coming?', body: <Options opts={CREW_OPTS} selected={[value.crew]} onPick={single((crew: CrewType) => ({ ...value, crew }))} /> },
    { title: 'What’s your pace?', body: <Options opts={PACE_OPTS} selected={[value.pace]} onPick={single((pace: TravelPace) => ({ ...value, pace }))} /> },
    {
      title: 'Daily budget per person?',
      subtitle: 'Only Atlas AI on this phone sees this.',
      body: <Options opts={BUDGET_OPTS} selected={[value.budgetTier]} onPick={single((budgetTier: ComfortTier) => ({ ...value, budgetTier }))} />,
    },
    {
      title: 'What do you love?',
      subtitle: 'Pick up to 4.',
      multi: true,
      body: (
        <Options
          opts={LOVE_OPTS}
          selected={value.loves}
          onPick={(c: Category) => {
            haptic.select();
            const has = value.loves.includes(c);
            if (!has && value.loves.length >= 4) return;
            onChange({ ...value, loves: has ? value.loves.filter((x) => x !== c) : [...value.loves, c] });
          }}
        />
      ),
    },
    { title: 'Morning or night?', body: <Options opts={ENERGY_OPTS} selected={[value.energy]} onPick={single((energy: Energy) => ({ ...value, energy }))} /> },
    {
      title: 'Anything to skip?',
      subtitle: 'Optional — leave empty to keep everything.',
      multi: true,
      body: (
        <Options
          opts={AVOID_OPTS}
          selected={value.avoid}
          onPick={(a: AvoidId) => {
            haptic.select();
            onChange({ ...value, avoid: value.avoid.includes(a) ? value.avoid.filter((x) => x !== a) : [...value.avoid, a] });
          }}
        />
      ),
    },
  ];
  const p = pages[page];

  return (
    <View style={{ flex: 1 }}>
      <Header onClose={page === 0 ? onClose : () => setPage(page - 1)} right={<Text style={[type.label, { color: colors.subtle }]}>{page + 1} of {total}</Text>} />
      <View style={[styles.progress, { backgroundColor: colors.surfaceRaised }]}>
        <View style={{ width: `${((page + 1) / total) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: colors.accent }} />
      </View>
      <Animated.View key={page} entering={slideIn(1)} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
          <CopilotBadge />
          <Text accessibilityRole="header" style={[type.hero, { color: colors.text, marginTop: 16 }]}>
            {p.title}
          </Text>
          {p.subtitle ? <Text style={[type.body, { color: colors.subtle, marginTop: 8 }]}>{p.subtitle}</Text> : null}
          <View style={{ marginTop: 24 }}>{p.body}</View>
        </ScrollView>
      </Animated.View>
      {p.multi ? (
        <CtaBar>
          <PrimaryButton label={page + 1 === total ? 'Plan my trip' : 'Continue'} icon={page + 1 === total ? 'sparkles' : undefined} trailingIcon={page + 1 === total ? undefined : 'arrow-forward'} onPress={next} />
        </CtaBar>
      ) : null}
    </View>
  );
}

function Options<T extends string | number>({ opts, selected, onPick }: { opts: Opt<T>[]; selected: T[]; onPick: (v: T) => void }) {
  const { colors, type, radii, touch } = useTheme();
  return (
    <View style={styles.grid}>
      {opts.map((o, i) => {
        const on = selected.includes(o.id);
        return (
          <Animated.View key={String(o.id)} entering={riseIn(i * 35)} style={{ width: '48%' }}>
            <PressableScale
              onPress={() => onPick(o.id)}
              scaleTo={0.96}
              feedback="none"
              accessibilityRole={'checkbox'}
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${o.label}${o.hint ? `, ${o.hint}` : ''}`}
              style={{
                minHeight: Math.max(touch * 2, 104),
                marginBottom: 12,
                padding: 16,
                borderRadius: radii.xl,
                borderWidth: 2,
                borderColor: on ? colors.accent : colors.glassBorder,
                backgroundColor: on ? colors.accentSoft : colors.glass,
              }}
            >
              <Text style={{ fontSize: 28 }}>{o.emoji}</Text>
              <Text style={[type.h3, { color: colors.text, marginTop: 8 }]}>{o.label}</Text>
              {o.hint ? <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>{o.hint}</Text> : null}
              {on ? <Ionicons name="checkmark-circle" size={22} color={colors.accent} style={{ position: 'absolute', top: 12, right: 12 }} /> : null}
            </PressableScale>
          </Animated.View>
        );
      })}
    </View>
  );
}

/* ───────────────────────────── Thinking ───────────────────────────── */

function Thinking({ destination }: { destination: string }) {
  const { colors, type } = useTheme();
  const reduce = useCalmMotion();
  const spin = useSharedValue(0);
  const [line, setLine] = useState(0);
  const lines = ['Reading your vibe…', `Finding the best spots in ${destination}…`, 'Checking travel times between stops…', 'Balancing the budget…'];

  useEffect(() => {
    if (!reduce) spin.value = withRepeat(withTiming(360, { duration: 2400, easing: Easing.linear }), -1, false);
    const t = setInterval(() => setLine((l) => (l + 1) % lines.length), 650);
    return () => clearInterval(t);
  }, [spin, reduce, lines.length]);
  const orb = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }} accessibilityLiveRegion="polite">
      <Animated.View style={orb}>
        <LinearGradient colors={graphite} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.orb}>
          <Ionicons name="sparkles" size={44} color="#fff" />
        </LinearGradient>
      </Animated.View>
      <Text style={[type.h1, { color: colors.text, marginTop: 28, textAlign: 'center' }]}>Planning your days</Text>
      <Animated.Text key={line} entering={FadeIn.duration(DURATION.base).easing(EASE)} style={[type.body, { color: colors.subtle, marginTop: 8, textAlign: 'center' }]}>
        {lines[line]}
      </Animated.Text>
    </View>
  );
}

/* ───────────────────────────── Result ───────────────────────────── */

function Result({
  session,
  tripName,
  isOrganizer,
  replaces,
  onClose,
  onShuffle,
  onRestart,
  onApply,
  onDeck,
}: {
  session: CopilotSession;
  tripName: string;
  isOrganizer: boolean;
  /** An earlier Atlas AI plan is on the itinerary, and adding this one takes its place. */
  replaces: boolean;
  onClose: () => void;
  onShuffle: () => void;
  onRestart: () => void;
  onApply: () => void;
  onDeck: (cards: CopilotSession['plan'][number]['stops'][number]['card'][]) => void;
}) {
  const { colors, type, radii } = useTheme();
  const chips = profileChips(session.profile);
  const stops = planStops(session.plan);
  const days = session.plan.filter((d) => d.stops.length > 0);

  return (
    <View style={{ flex: 1 }}>
      <Header onClose={onClose} right={<PrimaryButton label="Shuffle" icon="shuffle" variant="ghost" size="md" onPress={onShuffle} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        <CopilotBadge />
        <Text accessibilityRole="header" style={[type.hero, { color: colors.text, marginTop: 16 }]}>
          {stops.length === 0 ? 'No new stops fit.' : session.appliedAt ? (isOrganizer ? 'Your plan is on the itinerary.' : 'Your plan is with the crew.') : 'Your plan is ready.'}
        </Text>
        <Text style={[type.body, { color: colors.subtle, marginTop: 8 }]}>
          {stops.length === 0
            ? `Your days in ${tripName} are already full around what’s booked. Pick from the ideas below, shuffle, or change your answers.`
            : `${stops.length} stops over ${days.length} ${days.length === 1 ? 'day' : 'days'} for ${tripName}. Every stop fits your budget, and there’s time to get between them.`}
        </Text>
        <View style={[styles.chips, { marginTop: 16 }]}>
          {chips.map((c) => (
            <View key={c.label} style={[styles.chip, { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder }]}>
              <Text style={[type.caption, { color: colors.text }]}>
                {c.emoji} {c.label}
              </Text>
            </View>
          ))}
        </View>

        {stops.length === 0 ? (
          <View style={{ marginTop: 16 }}>
            <InlineError tone="info" message="Your days are already full, or nothing matched. Try Shuffle, change your answers, or add more cards to the deck." />
          </View>
        ) : null}

        {(stops.length ? session.plan : []).map((d, di) => (
          <Animated.View key={d.day} entering={riseIn(60 * di)} style={[styles.day, { backgroundColor: colors.glass, borderColor: colors.glassBorder, borderRadius: radii.xxl }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={[type.overline, { color: colors.accentText }]}>
                  {weekday(d.day)} · {formatDay(d.day)}
                </Text>
                <Text style={[type.h2, { color: colors.text, marginTop: 2 }]}>
                  {d.stops.length ? `${d.theme.emoji} ${d.theme.label}` : '✅ Already planned'}
                </Text>
              </View>
              {d.stops.length ? <Text style={[type.label, { color: colors.success }]}>~{formatCents(d.totalPerPersonCents, { whole: true })}/person</Text> : null}
            </View>
            {d.stops.length === 0 ? <Text style={[type.bodySm, { color: colors.subtle }]}>What’s already on your itinerary fills this day.</Text> : null}
            {d.stops.map((s, i) => (
              <View key={s.card.id} style={{ flexDirection: 'row', paddingTop: 12 }} accessible accessibilityLabel={`${formatTime(s.startTime)}: ${s.card.title}. ${s.reasons.join('. ')}`}>
                <View style={{ width: 58, alignItems: 'flex-start' }}>
                  <Text style={[type.label, { color: colors.text }]}>{formatTime(s.startTime).replace(' ', '\n')}</Text>
                </View>
                <View style={{ alignItems: 'center', width: 18, marginRight: 12 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent, marginTop: 4 }} />
                  {i < d.stops.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: colors.border, marginTop: 4 }} /> : null}
                </View>
                {s.card.imageUrl ? (
                  <Image source={{ uri: s.card.imageUrl }} style={{ width: 52, height: 52, borderRadius: 14 }} contentFit="cover" accessible={false} alt="" />
                ) : (
                  <CardArt category={s.card.category} emoji={s.card.emoji} size={52} />
                )}
                <View style={{ flex: 1, marginLeft: 12, paddingBottom: 8 }}>
                  <Text style={[type.h3, { color: colors.text }]} numberOfLines={2}>
                    {s.card.title}
                  </Text>
                  <Text style={[type.caption, { color: colors.subtle }]}>
                    {formatDuration(s.card.durationMin)} · {s.perPersonCents === 0 ? 'Free' : `${formatCents(s.perPersonCents, { whole: true })}/person`}
                  </Text>
                  {s.reasons.length ? (
                    <View style={[styles.chips, { marginTop: 8 }]}>
                      {s.reasons.map((r) => (
                        <View key={r} style={[styles.reason, { backgroundColor: colors.accentSoft }]}>
                          <Text style={[type.micro, { color: colors.accentText }]}>{r}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
          </Animated.View>
        ))}

        {session.more.length > 0 ? (
          <>
            <Text style={[type.h2, { color: colors.text, marginTop: 24, marginBottom: 12 }]}>More ideas for you</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24 }} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
              {session.more.map((s) => (
                <View key={s.card.id} style={[styles.idea, { borderRadius: radii.xl, backgroundColor: colors.surface }]}>
                  {s.card.imageUrl ? (
                    <Image source={{ uri: s.card.imageUrl }} style={{ width: '100%', height: 96 }} contentFit="cover" accessible={false} alt="" />
                  ) : (
                    <CardArt category={s.card.category} emoji={s.card.emoji} size={96} radius={0} style={{ width: '100%' }} />
                  )}
                  <View style={{ padding: 12, flex: 1 }}>
                    <Text style={[type.label, { color: colors.text }]} numberOfLines={2}>
                      {s.card.title}
                    </Text>
                    {s.reasons[0] ? <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>{s.reasons[0]}</Text> : null}
                  </View>
                  <IconButton icon="add" accessibilityLabel={`Send ${s.card.title} to the group deck`} onPress={() => onDeck([s.card])} size={36} variant="accent" style={{ position: 'absolute', top: 8, right: 8 }} />
                </View>
              ))}
            </ScrollView>
          </>
        ) : null}

        <PrimaryButton label="Change my answers" icon="create-outline" variant="ghost" size="md" style={{ marginTop: 16 }} onPress={onRestart} />
        <Text style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 8 }]}>
          Atlas AI runs on your phone. Your description and answers never leave it.
        </Text>
      </ScrollView>
      {stops.length > 0 && session.appliedAt ? (
        <CtaBar>
          <View accessible accessibilityLabel="This plan is already on the itinerary" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 48 }}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} style={{ marginRight: 8 }} />
            <Text style={[type.label, { color: colors.text }]}>{isOrganizer ? 'Added to the itinerary' : 'Proposed to the crew'}</Text>
          </View>
          <PrimaryButton label="Draft a fresh plan" icon="shuffle" variant="secondary" size="md" style={{ marginTop: 12 }} onPress={onShuffle} />
        </CtaBar>
      ) : stops.length > 0 ? (
        <CtaBar>
          <PrimaryButton label={replaces ? 'Replace my last plan' : isOrganizer ? 'Add plan to itinerary' : 'Propose plan to the crew'} icon="calendar" onPress={onApply} />
          <PrimaryButton label="Let the crew swipe on these" icon="albums-outline" variant="secondary" size="md" style={{ marginTop: 12 }} onPress={() => onDeck(stops.map((s) => s.stop.card))} />
        </CtaBar>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  prompt: { borderWidth: 1.5, padding: 16, marginTop: 20 },
  micRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  mic: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  reason: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  example: { flexDirection: 'row', padding: 16, borderRadius: 18, borderWidth: 1, marginBottom: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, marginTop: 8 },
  progress: { height: 6, borderRadius: 3, marginHorizontal: 24, marginTop: 12, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  orb: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  day: { padding: 16, borderWidth: 1, marginTop: 16 },
  idea: { width: 170, overflow: 'hidden', minHeight: 170 },
});
