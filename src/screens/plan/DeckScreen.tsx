import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { EmptyState } from '@/components/EmptyState';
import { HelpTip } from '@/components/HelpTip';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { SwipeDeck } from '@/components/SwipeDeck';
import { TopBar } from '@/components/TopBar';
import { ValidatedInput } from '@/components/ValidatedInput';
import { stretchLevel } from '@/logic/comfortZone';
import { deckProgress, orderDeck } from '@/logic/deckBuilder';
import { conflictsFor, conflictText } from '@/logic/needs';
import type { SwipeCard, SwipeDecision } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { swipe, undoSwipe, veto } from '@/services/deckService';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { getMyCap } from '@/services/moneyService';
import { Validator } from '@/services/validator';
import { useProfileStore } from '@/stores/profileStore';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useNeedsSummary, useTripData } from '@/viewmodels/useTripData';

export default function DeckScreen({ navigation, route }: RootScreenProps<'Deck'>) {
  useScreenTips('deck');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const needs = useNeedsSummary(data);
  const vibes = useProfileStore((s) => s.profile?.vibes ?? []);
  const [history, setHistory] = useState<string[]>([]);
  const [vetoCard, setVetoCard] = useState<SwipeCard | null>(null);
  const [reason, setReason] = useState('');
  const [vetoError, setVetoError] = useState<string | null>(null);
  const [myCap, setMyCap] = useState<number | null>(null);

  useEffect(() => {
    getMyCap(route.params.tripId).then((c) => setMyCap(c?.dailyCapCents ?? null)).catch(() => undefined);
  }, [route.params.tripId]);

  const vetoed = useMemo(() => new Set(data?.vetoes.map((v) => v.cardId) ?? []), [data?.vetoes]);
  const ordered = useMemo(() => (data ? orderDeck(data.cards, data.swipes, data.uid, vibes).filter((c) => !vetoed.has(c.id)) : []), [data, vibes, vetoed]);

  if (!data) {
    return (
      <Screen>
        <TopBar title="Swipe to Shape" />
        <EmptyState icon="map-outline" title="Trip not found" message="It may have been deleted." />
      </Screen>
    );
  }
  const progress = deckProgress(data.cards, data.swipes, data.uid);
  const myVetoes = data.vetoes.filter((v) => v.uid === data.uid).length;

  const onSwipe = (card: SwipeCard, decision: SwipeDecision) => {
    swipe(data.trip.id, card.id, decision);
    setHistory((h) => [...h.slice(-19), card.id]);
    if (decision === 'must') haptic.success();
    else haptic.tap();
  };

  const onUndo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    undoSwipe(data.trip.id, last);
    setHistory((h) => h.slice(0, -1));
    haptic.select();
  };

  const confirmVeto = () => {
    if (!vetoCard) return;
    try {
      veto(data.trip.id, vetoCard.id, reason);
      haptic.thud();
      toast(`Vetoed “${vetoCard.title}”. ${1 - myVetoes} left.`, { tone: 'success' });
      setVetoCard(null);
      setReason('');
    } catch (e) {
      setVetoError(errorMessage(e));
      haptic.warn();
    }
  };

  const badges = (card: SwipeCard) => {
    const conflicts = conflictsFor(card.tags, needs);
    const perPerson = card.costModel === 'shared' ? Math.ceil(card.estCostCents / Math.max(1, data.memberUids.length)) : card.estCostCents;
    const level = stretchLevel(perPerson, data.comfort, myCap);
    if (conflicts.length === 0 && level === 'fits') return null;
    return (
      <>
        {conflicts.slice(0, 2).map((c) => (
          <Badge key={c.flag} icon="accessibility-outline" text={conflictText(c)} />
        ))}
        {level === 'stretches' ? <Badge icon="cash-outline" text="Stretches the group’s comfort zone" /> : null}
        {level === 'overYourCap' ? <Badge icon="lock-closed-outline" text="Over your private budget (only you see this)" /> : null}
      </>
    );
  };

  return (
    <Screen scroll={ordered.length === 0}>
      <TopBar
        title="Swipe to Shape"
        subtitle={`${data.trip.name} · ${progress.done}/${progress.total} · vetoes left ${2 - myVetoes}`}
        right={<HelpTip title="Swipe to Shape" lines={['Right = yes, left = no, up = must-do. Or use the buttons.', 'Nobody sees your individual swipes — only group totals.', 'You have two vetoes per trip for true deal-breakers (⊘).']} />}
      />
      {ordered.length > 0 ? (
        <TourTarget id="deck.card" style={{ flex: 1 }}>
          <SwipeDeck cards={ordered} onSwipe={onSwipe} onUndo={onUndo} canUndo={history.length > 0} onVeto={(c) => { setVetoError(Validator.vetoLimit(myVetoes)); setVetoCard(c); }} badges={badges} memberCount={data.memberUids.length} />
        </TourTarget>
      ) : (
        <EmptyState
          icon="checkmark-done-outline"
          title="Deck done!"
          message="You’ve swiped every card. See how your crew lines up — only totals, never who said what."
          action={
            <View style={{ gap: 12 }}>
              <PrimaryButton label="See the consensus" icon="people" onPress={() => navigation.navigate('GroupDeck', { tripId: data.trip.id })} />
              <PrimaryButton label="Add a card or link" icon="add" variant="secondary" onPress={() => navigation.navigate('AddCard', { tripId: data.trip.id })} />
              {history.length > 0 ? <PrimaryButton label="Undo last swipe" icon="arrow-undo" variant="ghost" onPress={onUndo} /> : null}
            </View>
          }
        />
      )}

      <Sheet
        visible={!!vetoCard}
        onClose={() => setVetoCard(null)}
        title={`Veto “${vetoCard?.title ?? ''}”?`}
        subtitle={`A veto removes this card for everyone. You have ${2 - myVetoes} of 2 left.`}
        footer={<PrimaryButton label="Use a veto" icon="ban" variant="danger" onPress={confirmVeto} disabled={myVetoes >= 2} />}
      >
        {vetoError ? <InlineError message={vetoError} /> : null}
        <ValidatedInput label="Why? (optional, shown to the crew)" value={reason} onChangeText={setReason} placeholder="e.g. I get seasick" maxLength={120} />
        <Text style={[type.caption, { color: colors.subtle }]}>Changed your mind later? Take a veto back from Plan → Group deck.</Text>
      </Sheet>
    </Screen>
  );
}

function Badge({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,184,77,0.14)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
      <Ionicons name={icon} size={14} color={colors.warning} style={{ marginRight: 8 }} />
      <Text style={[type.caption, { color: colors.text, flex: 1 }]}>{text}</Text>
    </View>
  );
}
