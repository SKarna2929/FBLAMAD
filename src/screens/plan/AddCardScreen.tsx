import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardArt } from '@/components/CardArt';
import { Chip } from '@/components/Chip';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar, ModalHeader } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Stepper } from '@/components/Stepper';
import { ValidatedInput } from '@/components/ValidatedInput';
import { CATEGORY_INFO } from '@/data/catalog';
import { formatDuration } from '@/logic/dates';
import { parseSocialUrl } from '@/logic/linkIntake';
import { formatCents } from '@/logic/money';
import type { Category, CostModel } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { addCard, addLinkCard } from '@/services/deckService';
import { aiImportAvailable } from '@/services/importService';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { Validator } from '@/services/validator';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

import { LinkImportPanel } from './LinkImportPanel';

const CATEGORIES = Object.keys(CATEGORY_INFO) as Category[];
const EMOJIS = ['✨', '🍽️', '🏛️', '🎟️', '🌙', '🌿', '🛍️', '🏖️', '🥾', '🎨', '🎶', '🚤'];

/** Add your own card to the deck, or turn a TikTok / Instagram link into one. */
export default function AddCardScreen({ navigation, route }: RootScreenProps<'AddCard'>) {
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const [mode, setMode] = useState<'card' | 'link'>(route.params.mode ?? 'card');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>('activity');
  const [emoji, setEmoji] = useState('✨');
  const [costDollars, setCostDollars] = useState(20);
  const [costModel, setCostModel] = useState<CostModel>('perPerson');
  const [duration, setDuration] = useState(90);
  const [url, setUrl] = useState(route.params.url ?? '');
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = url ? parseSocialUrl(url) : null;
  const [ai] = useState(aiImportAvailable);

  const paste = async () => {
    const text = (await Clipboard.getStringAsync()).trim();
    if (!text) {
      toast('Your clipboard is empty. Copy a TikTok or Instagram link first.');
      return;
    }
    setUrl(text);
    haptic.select();
  };

  const submit = () => {
    if (!data) return;
    setError(null);
    try {
      if (mode === 'link') {
        const err = Validator.socialUrl(url);
        if (err) {
          setShowErrors(true);
          throw new Error(err);
        }
        addLinkCard(data.trip, url, title || null, category);
      } else {
        const err = Validator.shortText(title, 'Title');
        if (err) {
          setShowErrors(true);
          throw new Error(err);
        }
        addCard(data.trip, { title, emoji, category, description, estCostCents: costDollars * 100, costModel, durationMin: duration });
      }
      haptic.success();
      toast('Added to the deck — everyone can swipe on it now.', { tone: 'success' });
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error && !(e.name === 'ActionError') && e.message ? e.message : errorMessage(e));
      haptic.warn();
    }
  };

  const modeSwitch = (
    <View style={{ marginTop: 8, marginBottom: 16 }}>
      <Segmented
        accessibilityLabel="What to add"
        value={mode}
        onChange={setMode}
        options={[
          { id: 'card', label: 'Your idea', emoji: '💡' },
          { id: 'link', label: ai ? 'From a link' : 'TikTok / IG link', emoji: '🔗' },
        ]}
      />
    </View>
  );

  if (mode === 'link' && ai && data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <ModalHeader title="Add to the deck" onClose={() => navigation.goBack()} />
          <LinkImportPanel trip={data.trip} cards={data.cards} initialUrl={route.params.url} header={modeSwitch} onDone={() => navigation.goBack()} />
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ModalHeader title="Add to the deck" onClose={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {modeSwitch}

          {mode === 'link' ? (
            <>
              <Text style={[type.body, { color: colors.subtle, marginBottom: 16 }]}>Saw something great on TikTok or Instagram? Paste the link and it becomes a card the whole crew swipes on.</Text>
              <ValidatedInput label="Link" icon="link-outline" value={url} onChangeText={setUrl} validator={Validator.socialUrl} showErrors={showErrors} placeholder="https://www.tiktok.com/@…/video/…" autoCapitalize="none" keyboardType="url" maxLength={300} />
              <PrimaryButton label="Paste from clipboard" icon="clipboard-outline" variant="secondary" size="md" onPress={paste} />
              {parsed?.ok ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
                  <CardArt category={category} emoji={parsed.link.platform === 'tiktok' ? '🎵' : '📸'} size={52} platform={parsed.link.platform} />
                  <Text style={[type.bodySm, { color: colors.text, marginLeft: 12, flex: 1 }]}>
                    {parsed.link.platform === 'tiktok' ? 'TikTok' : 'Instagram'} {parsed.link.kind}
                    {parsed.link.handle ? ` from @${parsed.link.handle}` : ''} — looks good!
                  </Text>
                </View>
              ) : null}
              <View style={{ height: 14 }} />
              <ValidatedInput label="Card title (optional)" value={title} onChangeText={setTitle} placeholder="e.g. That hidden rooftop bar" maxLength={60} />
            </>
          ) : (
            <>
              <ValidatedInput label="What’s the idea?" value={title} onChangeText={setTitle} validator={(v) => Validator.shortText(v, 'Title')} showErrors={showErrors} placeholder="e.g. Sunrise kayak tour" maxLength={60} autoFocus />
              <ValidatedInput label="Details (optional)" value={description} onChangeText={setDescription} placeholder="Why it’s worth it" maxLength={500} multiline />
              <Text style={[type.overline, { color: colors.subtle, marginBottom: 8 }]}>Icon</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {EMOJIS.map((e) => (
                  <Chip key={e} label={e} selected={emoji === e} onPress={() => setEmoji(e)} size="sm" />
                ))}
              </View>
              <Stepper label="Cost" value={costDollars} min={0} max={2000} step={costDollars >= 100 ? 25 : 5} format={(v) => (v === 0 ? 'Free' : formatCents(v * 100, { whole: true }))} onChange={setCostDollars} />
              <View style={{ marginVertical: 8 }}>
                <Segmented
                  accessibilityLabel="Cost is"
                  value={costModel}
                  onChange={setCostModel}
                  options={[
                    { id: 'perPerson', label: 'Per person' },
                    { id: 'shared', label: 'Shared by group' },
                  ]}
                />
              </View>
              <Stepper label="Takes" value={duration} min={15} max={720} step={15} format={formatDuration} onChange={setDuration} />
            </>
          )}

          <Text style={[type.overline, { color: colors.subtle, marginTop: 16, marginBottom: 8 }]}>Category</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CATEGORIES.map((c) => (
              <Chip key={c} label={CATEGORY_INFO[c].label} emoji={CATEGORY_INFO[c].emoji} selected={category === c} onPress={() => setCategory(c)} size="sm" />
            ))}
          </View>
          <View style={{ marginTop: 16 }}>{error ? <InlineError message={error} /> : null}</View>
        </ScrollView>
        <CtaBar>
          <PrimaryButton label="Add to deck" icon="add" onPress={submit} />
        </CtaBar>
      </SafeAreaView>
    </View>
  );
}
