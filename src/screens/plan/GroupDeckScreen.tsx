import { useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { CardArt } from '@/components/CardArt';
import { ConsensusBar } from '@/components/ConsensusBar';
import { CountdownPill } from '@/components/CountdownPill';
import { HelpTip } from '@/components/HelpTip';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen, SectionTitle } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { CATEGORY_INFO } from '@/data/catalog';
import { ConsensusResult, ConsensusStatus, finishedSwipers, STATUS_LABEL } from '@/logic/consensus';
import { deckProgress } from '@/logic/deckBuilder';
import { formatDuration } from '@/logic/dates';
import { formatCents } from '@/logic/money';
import type { Category } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { removeVeto } from '@/services/deckService';
import { errorMessage } from '@/services/me';
import { toast } from '@/stores/toastStore';
import { sunrise } from '@/theme/colors';
import { useTheme } from '@/theme/theme';
import { deckDecision, nameOf, useConsensus, useDecisions, useTripData } from '@/viewmodels/useTripData';

const ORDER: ConsensusStatus[] = ['mustDo', 'matched', 'contested', 'pending', 'rejected', 'vetoed'];

/** Everything about the shared swipe deck: progress, vetoes, cards from the crew, and the Consensus Map. */
export default function GroupDeckScreen({ navigation, route }: RootScreenProps<'GroupDeck'>) {
  useScreenTips('groupDeck');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const decisions = useDecisions(data);
  const consensus = useConsensus(data, decisions);
  const [showAll, setShowAll] = useState(false);
  if (!data || !consensus) return null;

  const mine = deckProgress(data.cards, data.swipes, data.uid);
  const finished = finishedSwipers(data.cards, data.swipes, data.memberUids).length;
  const deck = deckDecision(data, decisions);
  const myVetoes = data.vetoes.filter((v) => v.uid === data.uid);
  const perfect = consensus.results.filter((r) => r.status !== 'vetoed' && r.denominator > 1 && r.yes + r.must === r.denominator);
  const compromiseId = consensus.compromise[data.uid];
  const compromise = compromiseId ? data.cards.find((c) => c.id === compromiseId) : null;

  return (
    <Screen>
      <TopBar
        title="Group deck"
        subtitle={data.trip.name}
        right={<HelpTip title="Swipe to Shape" lines={['Everyone swipes privately: right yes, left no, up must-do.', 'A card needs a strict majority. Must-dos with no “no” rise to the top.', 'Two vetoes each, for true deal-breakers. Only totals are ever shown.']} />}
      />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <ProgressRing ratio={mine.total ? mine.done / mine.total : 0} label={`${mine.done}/${mine.total}`} sublabel="you" size={76} />
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Text style={[type.h3, { color: colors.text }]}>{mine.done < mine.total ? `${mine.total - mine.done} cards waiting for you` : 'You’ve swiped every card'}</Text>
            <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>
              {finished} of {data.memberUids.length} travelers finished · vetoes left {2 - myVetoes.length}
            </Text>
            {deck ? <View style={{ marginTop: 8 }}><CountdownPill entry={deck} compact /></View> : null}
          </View>
        </View>
        <View style={{ marginTop: 16, gap: 12 }}>
          <PrimaryButton label={mine.done < mine.total ? 'Start swiping' : 'Review the deck'} icon="heart" onPress={() => navigation.navigate('Deck', { tripId: data.trip.id })} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <PrimaryButton label="Add idea" icon="add" variant="secondary" size="md" style={{ flex: 1 }} onPress={() => navigation.navigate('AddCard', { tripId: data.trip.id, mode: 'card' })} />
            <TourTarget id="groupDeck.paste" style={{ flex: 1 }}>
              <PrimaryButton label="TikTok / IG" icon="link" variant="secondary" size="md" onPress={() => navigation.navigate('AddCard', { tripId: data.trip.id, mode: 'link' })} />
            </TourTarget>
          </View>
        </View>
      </Card>

      {perfect.length > 0 ? (
        <>
          <SectionTitle title="Perfect matches" />
          {perfect.map((r) => (
            <LinearGradient key={r.card.id} colors={sunrise} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center' }}>
              <CardThumb result={r} size={48} />
              <View style={{ flex: 1, marginLeft: 12 }} accessible accessibilityLabel={`Perfect match: ${r.card.title}. Every traveler said yes.`}>
                <Text style={[type.overline, { color: colors.onGradient }]}>✨ 100% · everyone’s in</Text>
                <Text style={[type.h3, { color: colors.onGradient }]}>{r.card.title}</Text>
              </View>
            </LinearGradient>
          ))}
        </>
      ) : null}

      <SectionTitle title="Fair for everyone" />
      <Card>
        <Text style={[type.bodySm, { color: colors.subtle, marginBottom: 12 }]}>Share of each traveler’s must-dos that made the cut, so the loudest voice doesn’t win every time.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
          {data.members.map((m) => {
            const e = consensus.equity[m.uid];
            return (
              <View key={m.uid} accessible accessibilityLabel={`${nameOf(data, m.uid)}: ${e == null ? 'no must-dos yet' : `${Math.round(e * 100)} percent of must-dos made it`}`} style={{ alignItems: 'center', width: 64 }}>
                <Avatar config={m.avatar} size={44} framing="head" ring={e == null ? colors.border : e === 0 ? colors.danger : colors.accent} accessibilityLabel="" />
                <Text style={[type.label, { color: colors.text, marginTop: 4 }]}>{e == null ? '—' : `${Math.round(e * 100)}%`}</Text>
                <Text style={[type.caption, { color: colors.subtle }]} numberOfLines={1}>
                  {nameOf(data, m.uid)}
                </Text>
              </View>
            );
          })}
        </View>
        {consensus.equity[data.uid] === 0 && compromise ? (
          <InlineError tone="info" message={`None of your must-dos made it yet. Closest call: “${compromise.title}” — one more yes would add it.`} />
        ) : null}
      </Card>

      <SectionTitle title="Where the crew agrees" />
      <TourTarget id="groupDeck.agree">
      <Card>
        {(Object.keys(consensus.agreementByCategory) as Category[]).map((c) => {
          const a = consensus.agreementByCategory[c]!;
          return (
            <View key={c} accessible accessibilityLabel={`${CATEGORY_INFO[c].label}: ${a.ratio == null ? 'not enough swipes yet' : `${a.matched} of ${a.total} agreed`}`} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[type.label, { color: colors.text }]}>
                  {CATEGORY_INFO[c].emoji} {CATEGORY_INFO[c].label}
                </Text>
                <Text style={[type.caption, { color: colors.subtle }]}>{a.ratio == null ? 'waiting' : `${a.matched}/${a.total} agreed`}</Text>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceSunken, marginTop: 8, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round((a.ratio ?? 0) * 100)}%`, height: '100%', backgroundColor: colors.accent }} />
              </View>
            </View>
          );
        })}
      </Card>
      </TourTarget>

      <InlineError tone="info" message="Votes are shown as totals only — nobody can see how you swiped." />

      {ORDER.map((status) => {
        const list = consensus.results.filter((r) => r.status === status);
        if (list.length === 0) return null;
        const collapsed = !showAll && (status === 'pending' || status === 'rejected' || status === 'vetoed');
        return (
          <View key={status}>
            <SectionTitle title={`${STATUS_LABEL[status]} · ${list.length}`} />
            {(collapsed ? list.slice(0, 2) : list).map((r) => (
              <ResultCard key={r.card.id} result={r} status={status} />
            ))}
            {collapsed && list.length > 2 ? <PrimaryButton label={`Show all ${list.length}`} variant="ghost" size="md" onPress={() => setShowAll(true)} /> : null}
          </View>
        );
      })}

      {myVetoes.length > 0 ? (
        <>
          <SectionTitle title={`My vetoes · ${myVetoes.length} of 2`} />
          {myVetoes.map((v) => {
            const c = data.cards.find((x) => x.id === v.cardId);
            return (
              <Card key={v.id} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {c ? <CardArt category={c.category} emoji={c.emoji} size={40} /> : null}
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[type.h3, { color: colors.text }]}>{c?.title ?? 'Removed card'}</Text>
                    {v.reason ? <Text style={[type.caption, { color: colors.subtle }]}>“{v.reason}”</Text> : null}
                  </View>
                  <IconButton
                    icon="arrow-undo-outline"
                    accessibilityLabel="Take back this veto"
                    size={40}
                    onPress={() => {
                      try {
                        removeVeto(data.trip.id, v.id);
                        toast('Veto returned — you have it back.');
                      } catch (e) {
                        toast(errorMessage(e), { tone: 'error' });
                      }
                    }}
                  />
                </View>
              </Card>
            );
          })}
        </>
      ) : null}
    </Screen>
  );
}

function CardThumb({ result, size }: { result: ConsensusResult; size: number }) {
  return result.card.imageUrl ? (
    <Image source={{ uri: result.card.imageUrl }} style={{ width: size, height: size, borderRadius: size / 3 }} contentFit="cover" accessible={false} alt="" />
  ) : (
    <CardArt category={result.card.category} emoji={result.card.emoji} size={size} platform={result.card.source.platform} />
  );
}

function ResultCard({ result: r, status }: { result: ConsensusResult; status: ConsensusStatus }) {
  const { colors, type } = useTheme();
  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <CardThumb result={r} size={44} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[type.h3, { color: colors.text }]}>{r.card.title}</Text>
          <Text style={[type.caption, { color: colors.subtle }]}>
            {formatDuration(r.card.durationMin)} · {r.card.estCostCents === 0 ? 'Free' : formatCents(r.card.estCostCents, { whole: true })}
            {r.card.costModel === 'shared' ? ' shared' : ''}
            {r.nearMiss ? ' · one vote away' : ''}
          </Text>
        </View>
        {status === 'mustDo' ? <Ionicons name="star" size={18} color={colors.warning} /> : null}
      </View>
      {status === 'vetoed' ? <Text style={[type.caption, { color: colors.silent }]}>Someone used a veto on this one.</Text> : <ConsensusBar result={r} />}
    </Card>
  );
}

