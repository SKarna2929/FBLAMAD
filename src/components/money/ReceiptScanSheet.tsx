import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';

import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Sheet } from '@/components/Sheet';
import { formatCents } from '@/logic/money';
import { ReceiptItem, receiptNote } from '@/logic/receipt';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { ScannedReceipt, scanReceipt } from '@/services/receiptScanner';
import { useTheme } from '@/theme/theme';

/** What the form fills in when the person accepts a scan. */
export interface ReceiptFill {
  totalCents: number;
  merchant: string | null;
  /** Set when they chose to split by item. */
  items: ReceiptItem[] | null;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onUse: (fill: ReceiptFill) => void;
}

const SHOWN_ITEMS = 8;

/**
 * Take or pick a receipt photo, read it on the phone, and show what was found next to the photo.
 * Nothing reaches the form until the person taps Use, so a misread never becomes an expense.
 */
export function ReceiptScanSheet({ visible, onClose, onUse }: Props) {
  const { colors, type, radii } = useTheme();
  const [reading, setReading] = useState(false);
  const [scanned, setScanned] = useState<ScannedReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setScanned(null);
    setError(null);
    onClose();
  };

  const scan = async (source: 'camera' | 'library') => {
    setError(null);
    setReading(true);
    try {
      const s = await scanReceipt(source);
      if (s) {
        setScanned(s);
        if (s.receipt.totalCents !== null) haptic.success();
        else haptic.warn();
      }
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    } finally {
      setReading(false);
    }
  };

  const r = scanned?.receipt;
  const note = r ? receiptNote(r) : null;
  const itemsCents = r ? r.items.reduce((s, i) => s + i.cents, 0) : 0;
  // Splitting by item needs at least two items that fit inside the total (tax and tip are shared out).
  const canSplit = !!r && r.totalCents !== null && r.items.length >= 2 && itemsCents <= r.totalCents;

  const accept = (byItem: boolean) => {
    if (!r || r.totalCents === null) return;
    onUse({ totalCents: r.totalCents, merchant: r.merchant, items: byItem ? r.items : null });
    close();
  };

  const footer = r ? (
    <View style={{ gap: 8 }}>
      {r.totalCents !== null ? <PrimaryButton label={`Use ${formatCents(r.totalCents)}`} icon="checkmark" onPress={() => accept(false)} /> : null}
      {canSplit ? <PrimaryButton label="Use it and split by item" icon="list" variant="secondary" onPress={() => accept(true)} /> : null}
      <PrimaryButton label="Scan again" icon="camera-outline" variant="ghost" size="md" onPress={() => void scan('camera')} disabled={reading} />
    </View>
  ) : undefined;

  return (
    <Sheet visible={visible} onClose={close} title="Scan a receipt" subtitle={r ? undefined : 'Read on your phone. The photo isn’t uploaded or saved.'} footer={footer}>
      {reading ? (
        <View style={styles.reading} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.text} />
          <Text style={[type.body, { color: colors.text, marginTop: 12 }]}>Reading the receipt…</Text>
        </View>
      ) : !r ? (
        <View style={{ gap: 12 }}>
          <Text style={[type.body, { color: colors.subtle }]}>Lay the receipt flat in good light and fit the whole thing in the photo, top to total.</Text>
          <PrimaryButton label="Take a photo" icon="camera" onPress={() => void scan('camera')} />
          <PrimaryButton label="Choose a photo" icon="images-outline" variant="secondary" onPress={() => void scan('library')} />
        </View>
      ) : (
        <View>
          <View style={styles.top}>
            <Image source={{ uri: scanned?.uri }} style={[styles.photo, { borderRadius: radii.md, backgroundColor: colors.surfaceSunken }]} contentFit="contain" accessibilityLabel="Your receipt photo" />
            <View style={{ flex: 1, marginLeft: 16 }}>
              {r.merchant ? (
                <Text style={[type.label, { color: colors.subtle }]} numberOfLines={2}>
                  {r.merchant}
                </Text>
              ) : null}
              <Text style={[type.overline, { color: colors.subtle, marginTop: 8 }]}>Total</Text>
              <Text accessibilityLiveRegion="polite" style={[type.h1, { color: colors.text }]}>
                {r.totalCents !== null ? formatCents(r.totalCents) : '—'}
              </Text>
            </View>
          </View>

          {note ? (
            <View style={[styles.note, { borderRadius: radii.md, backgroundColor: note.tone === 'good' ? colors.successSoft : colors.warningSoft }]}>
              <Ionicons name={note.tone === 'good' ? 'checkmark-circle' : 'alert-circle'} size={18} color={note.tone === 'good' ? colors.success : colors.warning} style={{ marginRight: 8, marginTop: 1 }} />
              <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>{note.text}</Text>
            </View>
          ) : null}

          {r.subtotalCents !== null || r.taxCents !== null || r.tipCents !== null ? (
            <View style={{ marginTop: 12 }}>
              {r.subtotalCents !== null ? <Row label="Subtotal" cents={r.subtotalCents} /> : null}
              {r.taxCents !== null ? <Row label="Tax" cents={r.taxCents} /> : null}
              {r.tipCents !== null ? <Row label="Tip" cents={r.tipCents} /> : null}
            </View>
          ) : null}

          {r.items.length > 0 ? (
            <View style={{ marginTop: 16 }}>
              <Text style={[type.overline, { color: colors.subtle, marginBottom: 4 }]}>Items found</Text>
              {r.items.slice(0, SHOWN_ITEMS).map((it, i) => (
                <Row key={`${it.label}-${i}`} label={it.label} cents={it.cents} />
              ))}
              {r.items.length > SHOWN_ITEMS ? <Text style={[type.caption, { color: colors.subtle, marginTop: 4 }]}>and {r.items.length - SHOWN_ITEMS} more</Text> : null}
            </View>
          ) : null}
        </View>
      )}
      {error ? (
        <View style={{ marginTop: 12 }}>
          <InlineError message={error} />
        </View>
      ) : null}
    </Sheet>
  );
}

function Row({ label, cents }: { label: string; cents: number }) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}, ${formatCents(cents)}`}>
      <Text style={[type.body, { color: colors.text, flex: 1, marginRight: 12 }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[type.body, { color: colors.text }]}>{formatCents(cents)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reading: { alignItems: 'center', paddingVertical: 32 },
  top: { flexDirection: 'row', alignItems: 'center' },
  photo: { width: 96, height: 128 },
  note: { flexDirection: 'row', alignItems: 'flex-start', padding: 12, marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
});
