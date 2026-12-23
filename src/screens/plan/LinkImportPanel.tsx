import { type ReactNode, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { Chip } from '@/components/Chip';
import { ImportResultCard } from '@/components/ImportResultCard';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar } from '@/components/Screen';
import { ValidatedInput } from '@/components/ValidatedInput';
import { CATEGORY_INFO } from '@/data/catalog';
import { parseImportUrl } from '@/logic/aiImport';
import type { Category, SwipeCard, Trip } from '@/models';
import { addImportedPlaceCards } from '@/services/deckService';
import { ensureAiConsent } from '@/services/aiConsent';
import { haptic } from '@/services/haptics';
import { importLink, type LinkImport, type LocatedPlace } from '@/services/importService';
import { errorMessage, me } from '@/services/me';
import { Validator } from '@/services/validator';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';

const CATEGORIES = Object.keys(CATEGORY_INFO) as Category[];
const PLATFORM: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', web: 'web page' };

type Phase = { kind: 'idle' } | { kind: 'reading' } | { kind: 'found'; result: LinkImport; url: string } | { kind: 'nothing'; url: string; platform: LinkImport['material']['platform'] };

const urlError = (v: string) => {
  const p = parseImportUrl(v);
  return p.ok ? null : p.error;
};

const subtitleOf = (f: LocatedPlace) =>
  f.place?.subtitle ?? ([f.candidate.area, f.candidate.city, f.candidate.country].filter(Boolean).join(' · ') || null);

/** Paste a link → the AI reads it → tick the places to add to the deck. */
export function LinkImportPanel({ trip, cards, initialUrl, header, onDone }: { trip: Trip; cards: SwipeCard[]; initialUrl?: string; header: ReactNode; onDone: () => void }) {
  const { colors, type } = useTheme();
  const [url, setUrl] = useState(initialUrl ?? '');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [manualName, setManualName] = useState('');
  const [category, setCategory] = useState<Category>('activity');
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const paste = async () => {
    const text = (await Clipboard.getStringAsync()).trim();
    if (!text) {
      toast('Your clipboard is empty. Copy a link first.');
      return;
    }
    setUrl(text);
    setPhase({ kind: 'idle' });
    haptic.select();
  };

  const find = async () => {
    setError(null);
    const parsed = parseImportUrl(url);
    if (!parsed.ok) {
      setShowErrors(true);
      setError(parsed.error);
      haptic.warn();
      return;
    }
    if (!(await ensureAiConsent(me().uid))) return;
    setPhase({ kind: 'reading' });
    try {
      const result = await importLink(trip, parsed.url, cards);
      if (result.found.length === 0) {
        setPhase({ kind: 'nothing', url: parsed.url, platform: result.material.platform });
        setManualName('');
        return;
      }
      setPicked(new Set(result.found.flatMap((f, i) => (f.warning || f.duplicate ? [] : [i]))));
      setPhase({ kind: 'found', result, url: parsed.url });
      haptic.success();
    } catch (e) {
      setPhase({ kind: 'idle' });
      setError(errorMessage(e, 'Import didn’t work this time. Try again.'));
      haptic.warn();
    }
  };

  const add = () => {
    setError(null);
    try {
      let added = 0;
      if (phase.kind === 'found') {
        const chosen = phase.result.found.filter((_, i) => picked.has(i));
        if (chosen.length === 0) throw new Error('Tick at least one place, or go back.');
        added = addImportedPlaceCards(trip, chosen, phase.url, phase.result.material.platform).length;
      } else if (phase.kind === 'nothing') {
        const err = Validator.shortText(manualName, 'Name');
        if (err) {
          setShowErrors(true);
          throw new Error(err);
        }
        const name = Validator.sanitize(manualName);
        added = addImportedPlaceCards(
          trip,
          [{ candidate: { name, area: null, city: null, country: null, category, evidence: `Shared from ${PLATFORM[phase.platform]}`, confidence: 'high' }, place: null, warning: null, duplicate: null }],
          phase.url,
          phase.platform,
        ).length;
      }
      haptic.success();
      toast(added === 1 ? 'Added to the deck — everyone can swipe on it now.' : `Added ${added} places to the deck.`, { tone: 'success' });
      onDone();
    } catch (e) {
      setError(e instanceof Error && e.name !== 'ActionError' && e.message ? e.message : errorMessage(e));
      haptic.warn();
    }
  };

  const toggle = (i: number) => {
    haptic.select();
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const reading = phase.kind === 'reading';
  const cta =
    phase.kind === 'found'
      ? { label: picked.size === 1 ? 'Add 1 place to deck' : `Add ${picked.size} places to deck`, onPress: add, icon: 'add' as const, disabled: picked.size === 0 }
      : phase.kind === 'nothing'
        ? { label: 'Add to deck', onPress: add, icon: 'add' as const, disabled: false }
        : { label: reading ? 'Reading the post…' : 'Find the place', onPress: find, icon: 'sparkles-outline' as const, disabled: reading };

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {header}
        <Text style={[type.body, { color: colors.subtle, marginBottom: 16 }]}>
          Paste a TikTok, Instagram, YouTube or any web link. Atlas reads it, works out the exact place, and asks before adding anything.
        </Text>
        <ValidatedInput
          label="Link"
          icon="link-outline"
          value={url}
          onChangeText={(v) => {
            setUrl(v);
            if (phase.kind !== 'idle' && phase.kind !== 'reading') setPhase({ kind: 'idle' });
          }}
          validator={urlError}
          showErrors={showErrors}
          placeholder="https://…"
          autoCapitalize="none"
          keyboardType="url"
          maxLength={500}
        />
        <PrimaryButton label="Paste from clipboard" icon="clipboard-outline" variant="secondary" size="md" onPress={paste} disabled={reading} />

        {reading ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20 }} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.accentText} />
            <Text style={[type.bodySm, { color: colors.subtle, marginLeft: 10 }]}>Reading the post and finding the place…</Text>
          </View>
        ) : null}

        {phase.kind === 'found' ? (
          <View style={{ marginTop: 20 }}>
            <Text style={[type.overline, { color: colors.subtle, marginBottom: 8 }]}>{phase.result.found.length === 1 ? 'Found this place' : `Found ${phase.result.found.length} places`}</Text>
            {phase.result.found.map((f, i) => (
              <ImportResultCard
                key={`${f.candidate.name}-${i}`}
                title={f.candidate.name}
                subtitle={subtitleOf(f)}
                note={f.candidate.evidence || null}
                warning={f.duplicate === 'link' ? 'This link is already in the deck' : f.duplicate === 'place' ? 'Already in the deck' : f.place ? f.warning : 'Couldn’t pin it on the map'}
                imageUrl={f.place?.imageUrl ?? null}
                emoji={CATEGORY_INFO[f.candidate.category].emoji}
                checked={picked.has(i)}
                enabled={f.duplicate !== 'link'}
                onToggle={() => toggle(i)}
              />
            ))}
          </View>
        ) : null}

        {phase.kind === 'nothing' ? (
          <View style={{ marginTop: 20 }}>
            <Text style={[type.label, { color: colors.text }]}>Couldn’t tell which place this is.</Text>
            <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4, marginBottom: 14 }]}>
              Posts that don’t name the spot, or that need a login to view, don’t say enough. Type the name and it still goes in the deck with the link.
            </Text>
            <ValidatedInput label="What’s the place called?" value={manualName} onChangeText={setManualName} validator={(v) => Validator.shortText(v, 'Name')} showErrors={showErrors} placeholder="e.g. That hidden rooftop bar" maxLength={60} />
            <Text style={[type.overline, { color: colors.subtle, marginTop: 4, marginBottom: 8 }]}>Category</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATEGORIES.map((c) => (
                <Chip key={c} label={CATEGORY_INFO[c].label} emoji={CATEGORY_INFO[c].emoji} selected={category === c} onPress={() => setCategory(c)} size="sm" />
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ marginTop: 16 }}>{error ? <InlineError message={error} /> : null}</View>
      </ScrollView>
      <CtaBar>
        <PrimaryButton label={cta.label} icon={cta.icon} onPress={cta.onPress} disabled={cta.disabled} busy={reading} />
      </CtaBar>
    </>
  );
}
