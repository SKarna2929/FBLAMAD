import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { TourScrollView } from '@/components/tour/TourScrollView';
import { Chip } from '@/components/Chip';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { Stepper } from '@/components/Stepper';
import { MAX_DAILY_CAP_CENTS, TIERS, tierFor } from '@/logic/comfortZone';
import { formatCents } from '@/logic/money';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { getMyCap, setMyCap } from '@/services/moneyService';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

const QUICK = [0, 50, 80, 100, 150, 200, 300];

/** Quiet Budget: set a private daily cap. Only its tier is shared — never the amount. */
export default function BudgetCapScreen({ navigation, route }: RootScreenProps<'BudgetCap'>) {
  useScreenTips('budgetCap');
  const { colors, type, radii } = useTheme();
  const data = useTripData(route.params.tripId);
  const [dollars, setDollars] = useState(100);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyCap(route.params.tripId).then((c) => c && setDollars(Math.round(c.dailyCapCents / 100))).catch(() => undefined);
  }, [route.params.tripId]);

  const tier = TIERS[tierFor(dollars * 100)];

  const save = async () => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      const zone = await setMyCap(data.trip, dollars * 100);
      haptic.success();
      toast(zone && zone.publishedCount > 0 ? `Saved privately. Group zone: ${TIERS[zone.minTier].symbol} ${TIERS[zone.minTier].label}.` : 'Saved privately.', { tone: 'success' });
      navigation.goBack();
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title="My private budget" onClose={() => navigation.goBack()} />
        <TourScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
          <View style={{ alignItems: 'center', marginTop: 12 }}>
            <TourTarget id="budgetCap.amount">
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.accentSoft, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 }}>
                <Ionicons name="lock-closed" size={16} color={colors.text} style={{ marginRight: 8 }} />
                <Text style={[type.label, { color: colors.text }]}>Only you can see this number</Text>
              </View>
            </TourTarget>
            <Text style={[type.hero, { color: colors.text, marginTop: 16 }]} accessibilityLabel={`${formatCents(dollars * 100, { whole: true })} per day`}>
              {dollars === 0 ? '$0' : formatCents(dollars * 100, { whole: true })}
              <Text style={[type.h3, { color: colors.subtle }]}> /day</Text>
            </Text>
            <Text style={[type.body, { color: colors.subtle, marginTop: 8, textAlign: 'center' }]}>
              {dollars === 0 ? 'Guest mode — someone else is covering you.' : `That’s the ${tier.symbol} tier (${tier.label}). Only “${tier.symbol}” can reach the group.`}
            </Text>
          </View>

          <View style={{ marginTop: 24, padding: 16, borderRadius: radii.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <Stepper label="Per day" value={dollars} min={0} max={MAX_DAILY_CAP_CENTS / 100} step={dollars >= 200 ? 25 : 5} format={(v) => formatCents(v * 100, { whole: true })} onChange={setDollars} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {QUICK.map((q) => (
                <Chip key={q} label={q === 0 ? 'Guest' : `$${q}`} size="sm" selected={dollars === q} onPress={() => setDollars(q)} />
              ))}
            </View>
          </View>

          <Text style={[type.overline, { color: colors.subtle, marginTop: 24, marginBottom: 12 }]}>What happens to it</Text>
          {[
            ['phone-portrait-outline', 'Your exact number is stored in your phone’s secure keystore. It is never uploaded.'],
            ['layers-outline', 'Your phone publishes only a tier ($ to $$$$) into one shared minimum — with no name attached.'],
            ['people-outline', `The crew sees “${data?.comfort && data.comfort.publishedCount > 0 ? TIERS[data.comfort.minTier].symbol : '$$'} · everyone’s comfortable up to…”. Pricier plans get flagged politely, without pointing at anyone.`],
            ['flame-outline', 'Trip Burn deletes it after the trip.'],
          ].map(([icon, text]) => (
            <View key={text} style={{ flexDirection: 'row', marginBottom: 12 }}>
              <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.text} style={{ marginRight: 12, marginTop: 1 }} />
              <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>{text}</Text>
            </View>
          ))}
          {error ? <InlineError message={error} /> : null}
        </TourScrollView>
        <CtaBar>
          <PrimaryButton label="Save privately" icon="lock-closed" busy={busy} onPress={save} />
        </CtaBar>
      </SafeAreaView>
    </View>
  );
}
