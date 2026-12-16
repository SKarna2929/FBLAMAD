import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen, SectionTitle } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { formatInstant } from '@/logic/dates';
import { formatCents } from '@/logic/money';
import { netBalances, settleUp, Transfer } from '@/logic/settleUp';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { recordPayment, undoPayment } from '@/services/moneyService';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { nameOf, useTripData } from '@/viewmodels/useTripData';

/** Settle Up: everyone's balance, and a short list of payments (never more than N−1) that evens it all out. */
export default function SettleUpScreen({ route }: RootScreenProps<'SettleUp'>) {
  useScreenTips('settleUp');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const net = useMemo(() => (data ? netBalances(data.expenses, data.payments, data.memberUids) : {}), [data]);
  const transfers = useMemo(() => settleUp(net), [net]);
  if (!data) return null;
  const recent = [...data.payments].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);

  const markPaid = (t: Transfer) => {
    const p = recordPayment(data.trip, t);
    haptic.success();
    toast(`Marked ${formatCents(t.amountCents)} as paid.`, { tone: 'success', actionLabel: 'Undo', onAction: () => undoPayment(data.trip, p) });
  };

  return (
    <Screen>
      <TopBar title="Settle up" subtitle={data.trip.name} />

      <TourTarget id="settleUp.list">
      <Card>
        <Text style={[type.overline, { color: colors.subtle }]}>Balances</Text>
        {data.members.map((m) => {
          const v = net[m.uid] ?? 0;
          return (
            <View
              key={m.uid}
              accessible
              accessibilityLabel={`${nameOf(data, m.uid)}: ${v > 0 ? `is owed ${formatCents(v)}` : v < 0 ? `owes ${formatCents(-v)}` : 'even'}`}
              style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}
            >
              <Avatar config={m.avatar} size={36} framing="head" accessibilityLabel="" />
              <Text style={[type.body, { color: colors.text, flex: 1, marginLeft: 12 }]}>{nameOf(data, m.uid)}</Text>
              <Ionicons name={v > 0 ? 'arrow-down-circle' : v < 0 ? 'arrow-up-circle' : 'checkmark-circle'} size={18} color={v > 0 ? colors.success : v < 0 ? colors.warning : colors.silent} style={{ marginRight: 8 }} />
              <Text style={[type.h3, { color: v > 0 ? colors.success : v < 0 ? colors.warning : colors.subtle }]}>{v > 0 ? `gets ${formatCents(v)}` : v < 0 ? `owes ${formatCents(-v)}` : 'even'}</Text>
            </View>
          );
        })}
      </Card>
      </TourTarget>

      <SectionTitle title={transfers.length ? `Settle in ${transfers.length} ${transfers.length === 1 ? 'payment' : 'payments'}` : 'All square'} />
      {transfers.length === 0 ? (
        <EmptyState icon="happy-outline" title="Everyone’s even" message="Nothing to pay back. Nice crew." />
      ) : (
        <>
          <Text style={[type.caption, { color: colors.subtle, marginBottom: 12 }]}>
            Never more than {Math.max(0, data.members.length - 1)} payments for {data.members.length} people. Pay however you like, then mark it paid.
          </Text>
          {transfers.map((t, i) => {
            const from = data.memberByUid.get(t.fromUid);
            const to = data.memberByUid.get(t.toUid);
            const involved = t.fromUid === data.uid || t.toUid === data.uid;
            return (
              <Card key={i} style={{ marginBottom: 12, borderColor: involved ? colors.accent : undefined }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }} accessible accessibilityLabel={`${nameOf(data, t.fromUid)} pays ${nameOf(data, t.toUid, 'you')} ${formatCents(t.amountCents)}`}>
                  {from ? <Avatar config={from.avatar} size={36} framing="head" accessibilityLabel="" /> : null}
                  <Ionicons name="arrow-forward" size={18} color={colors.subtle} style={{ marginHorizontal: 8 }} />
                  {to ? <Avatar config={to.avatar} size={36} framing="head" accessibilityLabel="" /> : null}
                  <Text style={[type.body, { color: colors.text, flex: 1, marginLeft: 12 }]} numberOfLines={1}>
                    {nameOf(data, t.fromUid)} → {nameOf(data, t.toUid, 'you')}
                  </Text>
                  <Text style={[type.h3, { color: colors.accentText }]}>{formatCents(t.amountCents)}</Text>
                </View>
                {involved || data.isOrganizer ? (
                  <View style={{ marginTop: 12 }}>
                    <PrimaryButton label="Mark as paid" icon="checkmark" size="md" variant="secondary" onPress={() => markPaid(t)} />
                  </View>
                ) : null}
              </Card>
            );
          })}
        </>
      )}

      {recent.length > 0 ? (
        <>
          <SectionTitle title="Recent payments" />
          <Card>
            {recent.map((p) => (
              <Text key={p.id} style={[type.bodySm, { color: colors.subtle, marginBottom: 8 }]}>
                ✓ {nameOf(data, p.fromUid)} paid {nameOf(data, p.toUid, 'you')} {formatCents(p.amountCents)} · {formatInstant(p.createdAt)}
              </Text>
            ))}
          </Card>
        </>
      ) : null}
      <View style={{ marginTop: 12 }}>
        <InlineError tone="info" message="“At most N−1 payments” is guaranteed. Finding the absolute fewest is a famously hard math problem, so we don’t claim it." />
      </View>
    </Screen>
  );
}
