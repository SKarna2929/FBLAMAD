import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { IconButton } from '@/components/IconButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen, SectionTitle } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { formatInstant } from '@/logic/dates';
import { formatCents } from '@/logic/money';
import { encodeQr } from '@/logic/qrPayload';
import type { RootScreenProps } from '@/navigation/types';
import { confirmAction } from '@/services/dialog';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { closeExpense, deleteExpense } from '@/services/moneyService';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { nameOf, useTripData } from '@/viewmodels/useTripData';

export default function ExpenseDetailScreen({ navigation, route }: RootScreenProps<'ExpenseDetail'>) {
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const e = data?.expenses.find((x) => x.id === route.params.expenseId);
  if (!data || !e) {
    return (
      <Screen>
        <TopBar title="Expense" />
        <EmptyState icon="receipt-outline" title="Not found" message="This expense was deleted." />
      </Screen>
    );
  }
  const canEdit = e.payerUid === data.uid || data.isOrganizer;

  const remove = async () => {
    if (!(await confirmAction('Delete this expense?', 'Everyone’s balances update straight away.', 'Delete'))) return;
    try {
      deleteExpense(data.trip, e);
      haptic.thud();
      toast('Expense deleted.');
      navigation.goBack();
    } catch (err) {
      toast(errorMessage(err), { tone: 'error' });
    }
  };

  return (
    <Screen>
      <TopBar
        title={e.description}
        subtitle={formatInstant(e.createdAt)}
        right={canEdit ? <IconButton icon="create-outline" accessibilityLabel="Edit expense" onPress={() => navigation.navigate('AddExpense', { tripId: data.trip.id, expenseId: e.id })} size={44} /> : undefined}
      />
      <View style={{ alignItems: 'center', marginVertical: 12 }}>
        <Text style={{ fontSize: 44 }}>{e.emoji}</Text>
        <Text style={[type.hero, { color: colors.text, marginTop: 8 }]}>{formatCents(e.amountCents)}</Text>
        <Text style={[type.body, { color: colors.subtle }]}>
          paid by {nameOf(data, e.payerUid)} · split {e.splitMode === 'equal' ? 'equally' : e.splitMode === 'percent' ? 'by percent' : 'by item'}
        </Text>
      </View>

      {e.open && e.joinKey ? (
        <Card style={{ alignItems: 'center' }}>
          <Text style={[type.h3, { color: colors.text }]}>Scan to join this bill</Text>
          <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4, marginBottom: 16, textAlign: 'center' }]}>Others open Budget → Scan bill and point their camera here.</Text>
          <View accessible accessibilityRole="image" accessibilityLabel="QR code to join this bill" style={{ padding: 16, backgroundColor: '#FFFFFF', borderRadius: 20 }}>
            <QRCode value={encodeQr({ tripId: data.trip.id, expenseId: e.id, joinKey: e.joinKey })} size={210} color="#0B0B0C" backgroundColor="#FFFFFF" />
          </View>
          <Text style={[type.caption, { color: colors.subtle, marginTop: 12 }]}>{e.participantUids.length} on the bill so far · updates live</Text>
          {canEdit ? <PrimaryButton label="Close the bill" icon="lock-closed-outline" variant="secondary" size="md" style={{ marginTop: 16, alignSelf: 'stretch' }} onPress={() => { closeExpense(data.trip, e); toast('Bill closed — no more joining.'); }} /> : null}
        </Card>
      ) : null}

      <SectionTitle title="Shares" />
      <Card>
        {Object.entries(e.splitCents)
          .sort((a, b) => b[1] - a[1])
          .map(([uid, cents]) => {
            const m = data.memberByUid.get(uid);
            return (
              <View key={uid} accessible accessibilityLabel={`${nameOf(data, uid)} owes ${formatCents(cents)}`} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                {m ? <Avatar config={m.avatar} size={34} framing="head" accessibilityLabel="" /> : null}
                <Text style={[type.body, { color: colors.text, flex: 1, marginLeft: 12 }]}>
                  {nameOf(data, uid)}
                  {e.percents?.[uid] != null ? ` · ${e.percents[uid]}%` : ''}
                </Text>
                <Text style={[type.h3, { color: colors.text }]}>{formatCents(cents)}</Text>
              </View>
            );
          })}
      </Card>

      {e.lines?.length ? (
        <>
          <SectionTitle title="Items" />
          <Card>
            {e.lines.map((l, i) => (
              <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={[type.body, { color: colors.text, flex: 1 }]}>
                  {l.label} <Text style={{ color: colors.subtle }}>· {l.uids.map((u) => nameOf(data, u)).join(', ')}</Text>
                </Text>
                <Text style={[type.body, { color: colors.text }]}>{formatCents(l.cents)}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[type.body, { color: colors.subtle }]}>Tax & tip (proportional)</Text>
              <Text style={[type.body, { color: colors.subtle }]}>{formatCents(e.amountCents - e.lines.reduce((s, l) => s + l.cents, 0))}</Text>
            </View>
          </Card>
        </>
      ) : null}

      {canEdit ? (
        <View style={{ marginTop: 24 }}>
          <PrimaryButton label="Delete expense" icon="trash-outline" variant="danger" onPress={remove} />
        </View>
      ) : null}
    </Screen>
  );
}
