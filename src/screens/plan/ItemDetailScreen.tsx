import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AvatarStack } from '@/components/AvatarStack';
import { Card } from '@/components/Card';
import { CardArt } from '@/components/CardArt';
import { CountdownPill } from '@/components/CountdownPill';
import { EmptyState } from '@/components/EmptyState';
import { InfoTile } from '@/components/InfoTile';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen, SectionTitle } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { TopBar } from '@/components/TopBar';
import { IconButton } from '@/components/IconButton';
import { formatDay, formatDuration, formatTime, minToTime, weekday } from '@/logic/dates';
import { hasCoords } from '@/logic/geo';
import { itemParticipants, perHeadCents } from '@/logic/ghostPrevention';
import { formatCents } from '@/logic/money';
import { conflictsFor, conflictText } from '@/logic/needs';
import { rippleEffect, RippleReport } from '@/logic/ripple';
import { cardToItem, endMin, isSequenced, ScheduledItem, suggestSlot } from '@/logic/schedule';
import type { ItineraryItem } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { confirmAction } from '@/services/dialog';
import { haptic } from '@/services/haptics';
import { newId } from '@/services/ids';
import { deleteItem, rsvp, saveItem, setItemStatus } from '@/services/itineraryService';
import { errorMessage } from '@/services/me';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { nameOf, useConsensus, useDecisions, useNeedsSummary, useTripData } from '@/viewmodels/useTripData';

export default function ItemDetailScreen({ navigation, route }: RootScreenProps<'ItemDetail'>) {
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const decisions = useDecisions(data);
  const consensus = useConsensus(data, decisions);
  const needs = useNeedsSummary(data);
  const [ripple, setRipple] = useState<{ report: RippleReport; item: ItineraryItem } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const item = data?.items.find((i) => i.id === route.params.itemId);
  if (!data || !item) {
    return (
      <Screen>
        <TopBar title="Itinerary" />
        <EmptyState icon="calendar-outline" title="Not found" message="This item was deleted." />
      </Screen>
    );
  }
  const { trip } = data;
  const decision = item.decisionId ? decisions.get(item.decisionId) : undefined;
  const participants = itemParticipants(item, data.memberUids, decision?.view);
  const perHead = perHeadCents(item, participants.length);
  const mine = item.rsvp[data.uid];
  const conflicts = conflictsFor(item.tags, needs);
  const lodging = item.kind === 'lodging';
  const booking = lodging || item.kind === 'transport';
  const flight = item.details?.flight;
  const canEdit = data.isOrganizer || item.proposedBy === data.uid;

  const guard = (fn: () => void) => {
    setError(null);
    try {
      fn();
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    }
  };

  const cancel = async () => {
    const ok = await confirmAction('Cancel this plan?', 'It stays on the list as cancelled, so you can restore it. We’ll show what else this affects.', 'Cancel plan');
    if (!ok) return;
    guard(() => {
      const before = data.items;
      const after = before.map((i) => (i.id === item.id ? { ...i, status: 'cancelled' as const } : i));
      const report = rippleEffect({ before, after, changedId: item.id, decisions: data.decisions, expenses: data.expenses, consensus: consensus?.results ?? [] });
      setItemStatus(trip, item, 'cancelled');
      haptic.thud();
      setRipple({ report, item });
    });
  };

  const fillGap = () => {
    if (!ripple?.report.suggestion || !ripple.report.gap) return;
    guard(() => {
      const draft = cardToItem(ripple.report.suggestion!, { tripId: trip.id, uid: data.uid, now: Date.now(), newId }, 0);
      const day = ripple.report.gap!.day;
      const slot = suggestSlot(data.items, day, draft.durationMin, { location: draft.location, travelMode: 'transit' }) ?? minToTime(ripple.report.gap!.startMin);
      saveItem(trip, { ...draft, day, startTime: slot, travelMode: 'transit', status: data.isOrganizer ? 'confirmed' : 'proposed' });
      haptic.success();
      toast(`Added “${draft.title}” at ${formatTime(slot)}.`, { tone: 'success' });
      setRipple(null);
    });
  };

  const remove = async () => {
    const ok = await confirmAction('Delete this item?', 'This removes it from the itinerary for everyone.', 'Delete');
    if (!ok) return;
    guard(() => {
      deleteItem(trip, item);
      toast('Deleted.', { actionLabel: 'Undo', onAction: () => saveItem(trip, { ...item }) });
      navigation.goBack();
    });
  };

  const openMaps = () => {
    const loc = item.location;
    if (!loc) return;
    const q = hasCoords(loc) ? `${loc.lat},${loc.lng}` : encodeURIComponent(item.details?.address ?? loc.name);
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
  };

  return (
    <Screen>
      <TopBar
        title={item.title}
        subtitle={item.status === 'cancelled' ? 'Cancelled' : item.status === 'proposed' ? 'Proposed' : 'Confirmed'}
        right={canEdit && item.status !== 'cancelled' ? <IconButton icon="create-outline" accessibilityLabel="Edit" onPress={() => navigation.navigate('ItemEditor', { tripId: trip.id, itemId: item.id })} size={44} /> : undefined}
      />
      {error ? <InlineError message={error} /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <CardArt category={item.kind === 'food' ? 'food' : lodging ? 'other' : 'activity'} emoji={item.emoji} size={72} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={[type.h3, { color: colors.text }]}>
            {item.day ? `${weekday(item.day)} ${formatDay(item.day)}` : 'Not scheduled yet'}
            {item.startTime && !lodging ? ` · ${formatTime(item.startTime)}–${flight ? `${formatTime(flight.arriveTime)}${flight.arriveDay !== item.day ? ` (${formatDay(flight.arriveDay)})` : ''}` : formatTime(minToTime(endMin(item as ScheduledItem)))}` : ''}
          </Text>
          {!lodging ? <Text style={[type.bodySm, { color: colors.subtle }]}>{formatDuration(item.durationMin)}{item.travelMode ? ` · getting there by ${item.travelMode}` : ''}</Text> : null}
          {item.location ? (
            <Text accessibilityRole="link" onPress={openMaps} style={[type.label, { color: colors.accentText, paddingVertical: 12, textDecorationLine: 'underline' }]}>
              📍 {item.location.name} · Open in maps
            </Text>
          ) : null}
        </View>
      </View>

      {item.status === 'cancelled' ? (
        <InlineError tone="info" message="This plan was cancelled." />
      ) : null}

      {booking ? (
        <>
          <SectionTitle title="Booking details" />
          {flight ? (
            <>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
                <InfoTile icon="airplane-outline" label="Flight" value={`${flight.airline} · ${flight.number}`} />
                <InfoTile icon="pricetag-outline" label="Fare" value={`${flight.fare} · ${flight.cabin[0].toUpperCase()}${flight.cabin.slice(1)}`} />
              </View>
              <InfoTile
                icon="navigate-outline"
                label="Route"
                value={`${flight.fromCode ?? flight.fromCity} → ${flight.toCode ?? flight.toCity} · ${flight.stops === 0 ? 'Nonstop' : `${flight.stops} ${flight.stops === 1 ? 'stop' : 'stops'}${flight.via.length ? ` (${flight.via.join(', ')})` : ''}`} · ${flight.passengers} ${flight.passengers === 1 ? 'traveler' : 'travelers'}`}
                style={{ marginBottom: 12 }}
              />
            </>
          ) : null}
          {lodging ? (
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
              <InfoTile icon="log-in-outline" label="Check-in" value={`${item.day ? formatDay(item.day) : '—'} · ${formatTime(item.details?.checkInTime ?? item.startTime ?? '15:00')}`} />
              <InfoTile icon="log-out-outline" label="Check-out" value={`${item.endDay ? formatDay(item.endDay) : '—'} · ${formatTime(item.details?.checkOutTime ?? '11:00')}`} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
            <InfoTile icon="barcode-outline" label="Confirmation" value={item.details?.confirmationCode ?? 'Not added'} accent={!!item.details?.confirmationCode} />
            <InfoTile icon="business-outline" label="Booked via" value={item.details?.provider ?? '—'} />
          </View>
          {item.details?.address ? <InfoTile icon="navigate-outline" label="Address" value={item.details.address} style={{ marginBottom: 12 }} /> : null}
        </>
      ) : null}

      {(item.estCostCents ?? 0) > 0 ? (
        <Card style={{ marginBottom: 12 }}>
          <Text style={[type.overline, { color: colors.subtle }]}>Price</Text>
          <Row label={item.costModel === 'shared' ? 'Total (shared)' : 'Per person'} value={formatCents(item.estCostCents ?? 0)} />
          {item.costModel === 'shared' ? <Row label={`Split between ${participants.length} going`} value={`${formatCents(perHead)} each`} strong /> : <Row label={`For ${participants.length} going`} value={formatCents((item.estCostCents ?? 0) * participants.length)} />}
        </Card>
      ) : null}

      {conflicts.length > 0 ? conflicts.map((c) => <InlineError key={c.flag} tone="info" message={`Heads up: ${conflictText(c)}`} />) : null}

      {item.status !== 'cancelled' && !lodging ? (
        <>
          <SectionTitle title="Who’s going" />
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AvatarStack avatars={data.members.filter((m) => participants.includes(m.uid)).map((m) => m.avatar)} size={34} max={6} accessibilityLabel={`${participants.length} going`} />
              <Text style={[type.label, { color: colors.text }]}>{participants.length} of {data.members.length} going</Text>
            </View>
            {decision ? (
              <View style={{ marginTop: 12 }}>
                <CountdownPill entry={decision} />
                {decision.view.optedOutUids.length > 0 ? (
                  <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>
                    Didn’t answer in time: {decision.view.optedOutUids.map((u) => nameOf(data, u)).join(', ')} — counted as out.
                  </Text>
                ) : null}
              </View>
            ) : null}
            <Text style={[type.label, { color: colors.text, marginTop: 16, marginBottom: 8 }]}>Are you in? {mine ? `(you said ${mine})` : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <PrimaryButton label="I’m in" icon="checkmark" size="md" variant={mine === 'in' ? 'accent' : 'secondary'} style={{ flex: 1 }} onPress={() => guard(() => { rsvp(trip.id, item, mine === 'in' ? null : 'in'); haptic.success(); })} />
              <PrimaryButton label="I’m out" icon="close" size="md" variant={mine === 'out' ? 'danger' : 'secondary'} style={{ flex: 1 }} onPress={() => guard(() => { rsvp(trip.id, item, mine === 'out' ? null : 'out'); haptic.tap(); })} />
            </View>
            {data.isOrganizer && !decision ? (
              <View style={{ marginTop: 12 }}>
                <PrimaryButton label="Set an answer deadline" icon="alarm-outline" variant="ghost" size="md" onPress={() => navigation.navigate('Decision', { tripId: trip.id, subjectType: 'item', refId: item.id })} />
              </View>
            ) : decision ? (
              <View style={{ marginTop: 12 }}>
                <PrimaryButton label="Deadline details" icon="alarm-outline" variant="ghost" size="md" onPress={() => navigation.navigate('Decision', { tripId: trip.id, subjectType: 'item', refId: item.id, decisionId: decision.decision.id })} />
              </View>
            ) : null}
          </Card>
        </>
      ) : null}

      {item.notes ? (
        <>
          <SectionTitle title="Notes" />
          <Text style={[type.body, { color: colors.text }]}>{item.notes}</Text>
        </>
      ) : null}

      <View style={{ gap: 12, marginTop: 24 }}>
        {item.status === 'proposed' && item.day && data.isOrganizer ? <PrimaryButton label="Confirm this plan" icon="checkmark-done" onPress={() => guard(() => { setItemStatus(trip, item, 'confirmed'); haptic.success(); toast('Confirmed.', { tone: 'success' }); })} /> : null}
        {item.status === 'proposed' && !item.day ? <PrimaryButton label="Give it a day and time" icon="calendar" onPress={() => navigation.navigate('ItemEditor', { tripId: trip.id, itemId: item.id })} /> : null}
        {item.status === 'cancelled' && canEdit ? <PrimaryButton label="Restore" icon="refresh" onPress={() => guard(() => setItemStatus(trip, item, item.day ? 'confirmed' : 'proposed'))} /> : null}
        {item.status !== 'cancelled' && canEdit && isSequenced(item) ? <PrimaryButton label="Cancel this plan" icon="close-circle-outline" variant="secondary" onPress={cancel} /> : null}
        {canEdit ? <PrimaryButton label="Delete" icon="trash-outline" variant="danger" onPress={remove} /> : null}
      </View>

      <Sheet
        visible={!!ripple}
        onClose={() => setRipple(null)}
        title="Ripple effect"
        subtitle={`What cancelling “${ripple?.item.title ?? ''}” changes`}
        footer={
          ripple?.report.suggestion ? (
            <PrimaryButton label={`Fill the gap with ${ripple.report.suggestion.title}`} icon="sparkles" onPress={fillGap} />
          ) : (
            <PrimaryButton label="Done" onPress={() => setRipple(null)} />
          )
        }
      >
        {ripple ? <RippleBody report={ripple.report} onUndo={() => { setItemStatus(trip, ripple.item, ripple.item.status); setRipple(null); toast('Restored.'); }} /> : null}
      </Sheet>
    </Screen>
  );
}

function RippleBody({ report, onUndo }: { report: RippleReport; onUndo: () => void }) {
  const { colors, type } = useTheme();
  const lines: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [];
  if (report.gap) lines.push({ icon: 'time-outline', text: `Frees ${formatTime(minToTime(report.gap.startMin))}–${formatTime(minToTime(report.gap.endMin))} on ${formatDay(report.gap.day)}.` });
  for (const i of report.resolvedIssues) lines.push({ icon: 'checkmark-circle-outline', text: `Fixed: ${i.message}` });
  for (const i of report.newIssues) lines.push({ icon: 'alert-circle-outline', text: `New conflict: ${i.message}` });
  for (const d of report.orphanedDecisions) lines.push({ icon: 'alarm-outline', text: `The deadline “${d.title}” no longer applies.` });
  for (const e of report.affectedExpenses) lines.push({ icon: 'receipt-outline', text: `Expense “${e.description}” was logged for this — check if it needs a refund.` });
  if (report.suggestion) lines.push({ icon: 'bulb-outline', text: `Near miss from the deck that fits: ${report.suggestion.title} (${formatDuration(report.suggestion.durationMin)}).` });
  if (lines.length === 0) lines.push({ icon: 'checkmark-circle-outline', text: 'Nothing else is affected.' });
  return (
    <View>
      {lines.map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', marginBottom: 12 }}>
          <Ionicons name={l.icon} size={20} color={colors.text} style={{ marginRight: 12, marginTop: 1 }} />
          <Text style={[type.body, { color: colors.text, flex: 1 }]}>{l.text}</Text>
        </View>
      ))}
      <PrimaryButton label="Undo cancel" icon="arrow-undo" variant="ghost" size="md" onPress={onUndo} />
    </View>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
      <Text style={[type.body, { color: colors.subtle }]}>{label}</Text>
      <Text style={[strong ? type.h3 : type.body, { color: strong ? colors.accentText : colors.text }]}>{value}</Text>
    </View>
  );
}
