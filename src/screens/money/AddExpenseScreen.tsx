import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { Chip } from '@/components/Chip';
import { ReceiptFill, ReceiptScanSheet } from '@/components/money/ReceiptScanSheet';
import { EmptyState } from '@/components/EmptyState';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { MemberPicker } from '@/components/MemberPicker';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Stepper } from '@/components/Stepper';
import { ValidatedInput } from '@/components/ValidatedInput';
import { centsToInput, formatCents } from '@/logic/money';
import { computeSplit } from '@/logic/splitter';
import { cardView, limitAlert, limitAlertText } from '@/logic/tripCards';
import type { Expense, ExpenseLine, SpendCategory, SplitMode } from '@/models';
import { categorize, SPEND_CATEGORIES, SPEND_ORDER } from '@/logic/spending';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { receiptScanAvailable } from '@/services/receiptScanner';
import { addExpense, ExpenseDraft, getMyCap, validateExpense } from '@/services/moneyService';
import { Validator } from '@/services/validator';
import { useCardStore } from '@/stores/cardStore';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { nameOf, useTripData } from '@/viewmodels/useTripData';


interface LineDraft {
  label: string;
  amount: string;
  uids: string[];
}

export default function AddExpenseScreen({ navigation, route }: RootScreenProps<'AddExpense'>) {
  useScreenTips('addExpense');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const existing = data?.expenses.find((e) => e.id === route.params.expenseId);
  const [description, setDescription] = useState(existing?.description ?? '');
  const [spend, setSpend] = useState<SpendCategory>(existing ? categorize(existing) : 'food');
  const emoji = SPEND_CATEGORIES[spend].emoji;
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amountCents) : '');
  const [payer, setPayer] = useState(existing?.payerUid ?? data?.uid ?? '');
  const [mode, setMode] = useState<SplitMode>(existing?.splitMode ?? 'equal');
  const [uids, setUids] = useState<string[]>(existing?.participantUids ?? data?.memberUids ?? []);
  const [open, setOpen] = useState(existing?.open ?? false);
  const [percents, setPercents] = useState<Record<string, number>>(() => existing?.percents ?? evenPercents(data?.memberUids ?? []));
  const [lines, setLines] = useState<LineDraft[]>(() => existing?.lines?.map((l) => ({ label: l.label, amount: centsToInput(l.cents), uids: l.uids })) ?? [{ label: '', amount: '', uids: data ? [data.uid] : [] }]);
  const [scanOpen, setScanOpen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cap, setCap] = useState<number | null>(null);
  // Only a new expense is held back by a frozen card; fixing one that's already there isn't spending.
  const frozen = useCardStore((s) => (data ? s.isFrozen(data.uid, data.trip.id) : false)) && !existing;

  useEffect(() => {
    getMyCap(route.params.tripId)
      .then((c) => setCap(c?.dailyCapCents ?? null))
      .catch(() => undefined);
  }, [route.params.tripId]);

  const amountCents = Validator.moneyString(amount) ? 0 : Validator.toCents(amount);
  const parsedLines: ExpenseLine[] = lines.map((l) => ({ label: Validator.sanitize(l.label), cents: Validator.moneyString(l.amount) ? 0 : Validator.toCents(l.amount), uids: l.uids }));
  const draft: ExpenseDraft = { description, emoji, spendCategory: spend, amountCents, payerUid: payer, splitMode: mode, participantUids: uids, percents, lines: parsedLines, open };
  const preview = amountCents > 0 ? computeSplit(mode, amountCents, draft) : {};

  if (!data) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ModalHeader title="Expense" onClose={() => navigation.goBack()} />
        <EmptyState icon="map-outline" title="Trip not found" message="It may have been deleted." />
      </SafeAreaView>
    );
  }
  const liveError = Validator.moneyString(amount) ?? validateExpense(data.trip, [...data.memberByUid.values()], draft);
  const percentTotal = Object.values(percents).reduce((s, p) => s + p, 0);
  const toggle = (list: string[], uid: string) => (list.includes(uid) ? list.filter((u) => u !== uid) : [...list, uid]);

  const openScan = () => {
    if (receiptScanAvailable()) setScanOpen(true);
    else toast('Receipt scanning works in the installed app, because it reads the photo on your phone. Type the amount instead.');
  };

  /** Fills the form from an accepted receipt scan; the person still checks it and saves. */
  const applyReceipt = (fill: ReceiptFill) => {
    setAmount(centsToInput(fill.totalCents));
    if (!description.trim() && fill.merchant) setDescription(fill.merchant.slice(0, 60));
    if (fill.items) {
      const sharers = uids.length ? uids : [data.uid];
      setMode('itemized');
      setLines(fill.items.map((i) => ({ label: i.label.slice(0, 40), amount: centsToInput(i.cents), uids: sharers })));
    }
    setError(null);
    toast(fill.items ? 'Filled in by item. Pick who had what, then save.' : 'Amount filled in from the receipt. Check it, then save.', { tone: 'success' });
  };

  /** What to say after saving: a limit alert if this expense crossed the line, otherwise the usual. */
  const savedNote = (e: Expense): { text: string; tone: 'success' | 'info' } => {
    const { limitAlerts, hideAmounts } = useCardStore.getState();
    const input = { uid: data.uid, startDate: data.trip.startDate, endDate: data.trip.endDate, capCents: cap };
    const after = cardView('mine', { ...input, expenses: [...data.expenses.filter((x) => x.id !== e.id), e] });
    const alert = limitAlerts ? limitAlert(cardView('mine', { ...input, expenses: data.expenses }).spent, after.spent, after.limit) : null;
    if (alert) return { text: limitAlertText(alert, after, hideAmounts), tone: 'info' };
    return { text: e.open ? 'Saved — show its QR code so others can join.' : 'Expense saved.', tone: 'success' };
  };

  const save = () => {
    setError(null);
    if (liveError) {
      setShowErrors(true);
      setError(liveError);
      haptic.warn();
      return;
    }
    try {
      const e = addExpense(data.trip, [...data.memberByUid.values()], draft, undefined, existing?.id);
      if (frozen) useCardStore.getState().setFrozen(data.uid, data.trip.id, false);
      const note = savedNote(e);
      if (note.tone === 'info') haptic.warn();
      else haptic.success();
      toast(note.text, { tone: note.tone });
      if (e.open && !existing) navigation.replace('ExpenseDetail', { tripId: data.trip.id, expenseId: e.id });
      else navigation.goBack();
    } catch (err) {
      setError(errorMessage(err));
      haptic.warn();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title={existing ? 'Edit expense' : 'Add expense'} onClose={() => navigation.goBack()} />
        <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {frozen ? (
            <View accessible accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: colors.surfaceRaised, marginBottom: 16 }}>
              <Ionicons name="snow" size={20} color={colors.text} />
              <View style={{ flex: 1 }}>
                <Text style={[type.h3, { color: colors.text }]}>Your card is frozen</Text>
                <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>You paused your spending on this trip. Saving this expense unfreezes it.</Text>
              </View>
            </View>
          ) : null}
          <TourTarget id="addExpense.scan" style={{ marginBottom: 12 }}>
            <PrimaryButton label="Scan a receipt" icon="receipt-outline" variant="secondary" size="md" onPress={openScan} accessibilityHint="Take a photo of the receipt and fill in the amount from it" />
          </TourTarget>
          <ValidatedInput label="Amount (USD)" icon="cash-outline" value={amount} onChangeText={setAmount} validator={Validator.moneyString} showErrors={showErrors} keyboardType="decimal-pad" placeholder="0.00" maxLength={10} autoFocus={!existing} />
          <ValidatedInput label="What for" value={description} onChangeText={setDescription} validator={(v) => Validator.shortText(v, 'Description')} showErrors={showErrors} placeholder="e.g. Dinner in Trastevere" maxLength={60} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {SPEND_ORDER.map((c) => (
              <Chip key={c} label={SPEND_CATEGORIES[c].label} emoji={SPEND_CATEGORIES[c].emoji} selected={spend === c} onPress={() => setSpend(c)} size="sm" />
            ))}
          </View>

          <Text style={[type.overline, { color: colors.subtle, marginBottom: 12 }]}>Paid by</Text>
          <MemberPicker members={data.members} selected={[payer]} onToggle={setPayer} meUid={data.uid} label="Who paid" single />

          <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 12 }]}>Split</Text>
          <TourTarget id="addExpense.split">
          <Segmented
            accessibilityLabel="How to split"
            value={mode}
            onChange={setMode}
            options={[
              { id: 'equal', label: 'Equally' },
              { id: 'percent', label: 'By %' },
              { id: 'itemized', label: 'Itemized' },
            ]}
          />
          </TourTarget>
          <View style={{ marginTop: 16 }}>
            {mode === 'equal' ? (
              <>
                <MemberPicker members={data.members} selected={uids} onToggle={(u) => setUids((l) => toggle(l, u))} meUid={data.uid} label="Split between" />
                <PrimaryButton
                  label={open ? 'Open for QR joining ✓' : 'Leave open — others scan to join'}
                  icon="qr-code-outline"
                  variant={open ? 'accent' : 'secondary'}
                  size="md"
                  style={{ marginTop: 16 }}
                  onPress={() => {
                    setOpen((o) => !o);
                    if (!open) setUids([payer]);
                  }}
                />
                {open ? <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Starts with just the payer. Each person who scans the bill’s QR code is added and the split updates for everyone.</Text> : null}
              </>
            ) : null}
            {mode === 'percent' ? (
              <>
                {data.members.map((m) => (
                  <Stepper key={m.uid} label={nameOf(data, m.uid)} value={percents[m.uid] ?? 0} min={0} max={100} step={5} format={(v) => `${v}%`} onChange={(v) => setPercents((p) => ({ ...p, [m.uid]: v }))} />
                ))}
                <Text accessibilityLiveRegion="polite" style={[type.label, { color: percentTotal === 100 ? colors.success : colors.danger, marginTop: 8 }]}>
                  Total {percentTotal}% {percentTotal === 100 ? '✓' : '— needs to be 100%'}
                </Text>
              </>
            ) : null}
            {mode === 'itemized' ? (
              <>
                {lines.map((l, i) => (
                  <View key={i} style={{ padding: 12, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={[type.label, { color: colors.text, flex: 1 }]}>Line {i + 1}</Text>
                      {lines.length > 1 ? <IconButton icon="trash-outline" accessibilityLabel={`Remove line ${i + 1}`} onPress={() => setLines((ls) => ls.filter((_, k) => k !== i))} size={36} /> : null}
                    </View>
                    <ValidatedInput label="Item" value={l.label} onChangeText={(t) => setLines((ls) => ls.map((x, k) => (k === i ? { ...x, label: t } : x)))} placeholder="e.g. Pizza" maxLength={40} />
                    <ValidatedInput label="Amount" value={l.amount} onChangeText={(t) => setLines((ls) => ls.map((x, k) => (k === i ? { ...x, amount: t } : x)))} keyboardType="decimal-pad" placeholder="0.00" maxLength={10} />
                    <MemberPicker members={data.members} selected={l.uids} onToggle={(u) => setLines((ls) => ls.map((x, k) => (k === i ? { ...x, uids: toggle(x.uids, u) } : x)))} meUid={data.uid} label={`Who shared line ${i + 1}`} />
                  </View>
                ))}
                <PrimaryButton label="Add a line" icon="add" variant="ghost" size="md" onPress={() => setLines((ls) => [...ls, { label: '', amount: '', uids: [data.uid] }])} />
                <Text style={[type.caption, { color: colors.subtle, marginTop: 4 }]}>Anything left over (tax, tip) is split in proportion to what each person ordered.</Text>
              </>
            ) : null}
          </View>

          {Object.keys(preview).length > 0 ? (
            <View style={{ marginTop: 16, padding: 16, borderRadius: 18, backgroundColor: colors.surfaceRaised }}>
              <Text style={[type.overline, { color: colors.subtle, marginBottom: 8 }]}>Shares (to the cent)</Text>
              {Object.entries(preview)
                .sort(([a], [b]) => data.memberUids.indexOf(a) - data.memberUids.indexOf(b))
                .map(([u, c]) => (
                <View key={u} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                  <Text style={[type.body, { color: colors.text }]}>{nameOf(data, u)}</Text>
                  <Text style={[type.body, { color: colors.text }]}>{formatCents(c)}</Text>
                </View>
              ))}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} style={{ marginRight: 8 }} />
                <Text style={[type.caption, { color: colors.subtle }]}>Adds up to exactly {formatCents(amountCents)}</Text>
              </View>
            </View>
          ) : null}
          <View style={{ marginTop: 16 }}>{error ? <InlineError message={error} /> : null}</View>
        </TourScrollView>
        <ReceiptScanSheet visible={scanOpen} onClose={() => setScanOpen(false)} onUse={applyReceipt} />
        <CtaBar>
          <PrimaryButton label={existing ? 'Save changes' : frozen ? 'Unfreeze and save' : 'Save expense'} icon="checkmark" onPress={save} />
        </CtaBar>
      </SafeAreaView>
    </View>
  );
}

function evenPercents(uids: string[]): Record<string, number> {
  if (uids.length === 0) return {};
  const base = Math.floor(100 / uids.length);
  const out: Record<string, number> = {};
  uids.forEach((u, i) => (out[u] = base + (i < 100 - base * uids.length ? 1 : 0)));
  return out;
}
