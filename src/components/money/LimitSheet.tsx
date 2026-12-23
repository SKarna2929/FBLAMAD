import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Chip } from '@/components/Chip';
import { InlineError } from '@/components/InlineError';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Sheet } from '@/components/Sheet';
import { Slider } from '@/components/Slider';
import { useCountUp } from '@/components/useCountUp';
import { TIERS, tierFor } from '@/logic/comfortZone';
import { daysInRange } from '@/logic/dates';
import { formatCents } from '@/logic/money';
import { capFromSlider, SLIDER_STEP_CENTS, sliderMaxFor, tripLimitCents } from '@/logic/tripCards';
import type { Trip } from '@/models';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { setMyCap } from '@/services/moneyService';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useAmounts } from './amounts';

/** The tops of the comfort zones the crew sees. */
const PRESETS = [5_000, 10_000, 20_000];
const START = 10_000;

interface Props {
  visible: boolean;
  onClose: () => void;
  trip: Trip;
  capCents: number | null;
  /** My share of everything so far. */
  spentCents: number;
  onSaved: (capCents: number) => void;
  /** Opens the full page on how the number stays private. */
  onPrivacy: () => void;
}

/**
 * Sets my private limit. The slider works in dollars a day (the number the app keeps on this
 * phone); the total for the whole trip is what the card then counts down from.
 */
export function LimitSheet({ visible, onClose, trip, capCents, spentCents, onSaved, onPrivacy }: Props) {
  const { colors, type } = useTheme();
  const { money, hidden } = useAmounts();
  const [cap, setCap] = useState(capCents ?? START);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const days = daysInRange(trip.startDate, trip.endDate).length;
  const total = tripLimitCents(cap, trip.startDate, trip.endDate) ?? cap;
  const rolling = useCountUp(total, 220);
  const tier = TIERS[tierFor(cap)];
  const daily = `${formatCents(cap, { whole: true })} a day for ${days} ${days === 1 ? 'day' : 'days'}`;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await setMyCap(trip, cap);
      haptic.success();
      onSaved(cap);
      onClose();
      toast(hidden ? 'Limit saved.' : `Limit set to ${formatCents(total, { whole: true })}.`, { tone: 'success' });
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Your trip limit"
      subtitle={`${money(spentCents, { whole: true })} spent so far`}
      footer={<PrimaryButton label="Save limit" busy={busy} onPress={save} />}
    >
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${formatCents(total, { whole: true })} for the trip, ${daily}`} style={styles.amount}>
        <Text style={[type.hero, { color: colors.text }]}>{formatCents(Math.round(rolling / 100) * 100, { whole: true })}</Text>
        <Text style={[type.body, { color: colors.subtle, marginTop: 4 }]}>{daily}</Text>
      </View>
      <Slider value={cap} max={sliderMaxFor(capCents)} snap={capFromSlider} step={SLIDER_STEP_CENTS} onChange={setCap} accessibilityLabel="Daily limit" spoken={`${formatCents(cap, { whole: true })} a day`} />
      <View style={styles.presets}>
        {PRESETS.map((p) => (
          <Chip key={p} label={`${formatCents(p, { whole: true })}/day`} size="sm" selected={cap === p} onPress={() => setCap(p)} />
        ))}
      </View>
      <PressableScale
        onPress={() => {
          onClose();
          onPrivacy();
        }}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`Only you can see this. The crew sees just ${tier.label}. How it stays private.`}
        style={[styles.privacy, { backgroundColor: colors.surfaceRaised }]}
      >
        <Ionicons name="lock-closed" size={16} color={colors.text} />
        <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>Only you can see this. The crew sees “{tier.label}”, with no name on it.</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.text} />
      </PressableScale>
      {error ? <InlineError message={error} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  amount: { alignItems: 'center', paddingTop: 8, paddingBottom: 16 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 16, marginTop: 20, marginBottom: 4 },
});
