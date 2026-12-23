import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { Divider, ListRow } from '@/components/ListRow';
import { TourTarget } from '@/components/tour/TourTarget';
import { AskOption, askOptions } from '@/logic/homeFeed';
import { formatInviteCode } from '@/logic/inviteCode';
import type { SocialPlatform, Trip } from '@/models';
import { glow } from '@/theme/colors';
import { useTheme } from '@/theme/theme';

const PLATFORM: Partial<Record<SocialPlatform, { name: string; icon: keyof typeof Ionicons.glyphMap }>> = {
  tiktok: { name: 'TikTok', icon: 'logo-tiktok' },
  instagram: { name: 'Instagram post', icon: 'logo-instagram' },
  youtube: { name: 'YouTube video', icon: 'logo-youtube' },
};

interface Props {
  firstName: string;
  trips: Trip[];
  /** Trips that can still take new ideas; a link is saved to one of these. */
  openTrips: Trip[];
  onTrip: (tripId: string) => void;
  onPlan: (place?: string) => void;
  onJoin: (code?: string) => void;
  onLink: (tripId: string, url: string) => void;
  /** Missing until there's a trip to add a photo to. */
  onMoment?: () => void;
}

/**
 * One box for getting somewhere: a trip's name, a place to go, a TikTok or Instagram link, or an
 * invite code. It lists what the words could mean, and nothing happens until you pick.
 */
export function AskBar({ firstName, trips, openTrips, onTrip, onPlan, onJoin, onLink, onMoment }: Props) {
  const { colors, type, spacing, highContrast, isDark, touch } = useTheme();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState('');
  const options = useMemo(() => askOptions(text, trips), [text, trips]);

  const done = (go: () => void) => {
    setText('');
    input.current?.blur();
    go();
  };

  const rowsFor = (o: AskOption): { key: string; icon: keyof typeof Ionicons.glyphMap; label: string; sublabel?: string; go: () => void }[] => {
    switch (o.kind) {
      case 'trip':
        return [{ key: o.tripId, icon: 'briefcase-outline', label: o.name, sublabel: 'Open trip', go: () => onTrip(o.tripId) }];
      case 'plan':
        return [{ key: 'plan', icon: 'airplane-outline', label: `Plan a trip to “${o.place}”`, sublabel: 'Search for the place, then pick dates', go: () => onPlan(o.place) }];
      case 'join':
        return [{ key: 'join', icon: 'key-outline', label: `Join with code ${formatInviteCode(o.code)}`, go: () => onJoin(o.code) }];
      case 'link': {
        const p = PLATFORM[o.platform] ?? { name: 'link', icon: 'link-outline' as const };
        if (openTrips.length === 0) return [{ key: 'link', icon: p.icon, label: 'Plan a trip first', sublabel: `Then you can save this ${p.name} to it`, go: () => onPlan() }];
        return openTrips.slice(0, 3).map((t) => ({ key: t.id, icon: p.icon, label: `Save this ${p.name} to ${t.name}`, sublabel: 'The crew can vote on it', go: () => onLink(t.id, o.url) }));
      }
      case 'badLink':
        return [];
    }
  };
  const rows = options.flatMap(rowsFor);
  const problem = options.find((o) => o.kind === 'badLink');
  const submit = () => (rows[0] ? done(rows[0].go) : input.current?.focus());

  return (
    <View style={{ marginTop: 20 }}>
      <TourTarget id="trips.ask">
      <LinearGradient
        colors={highContrast ? [colors.outline, colors.outline] : glow}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.edge, { boxShadow: isDark || highContrast ? undefined : '0 10px 30px rgba(160,107,224,0.16), 0 4px 14px rgba(255,107,107,0.10)' }]}
      >
        <View style={[styles.box, { backgroundColor: colors.surface }]}>
          <View style={styles.field}>
            <LinearGradient aria-hidden colors={glow} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.orb} />
            <TextInput
              ref={input}
              value={text}
              onChangeText={setText}
              onSubmitEditing={submit}
              placeholder={`Where to next, ${firstName}?`}
              placeholderTextColor={colors.subtle}
              accessibilityLabel="Where to next?"
              accessibilityHint="Type a trip or a place, or paste a TikTok or Instagram link or an invite code"
              autoCorrect={false}
              maxLength={300}
              returnKeyType="go"
              style={[type.body, styles.input, { color: colors.text, minHeight: touch }]}
            />
            {text ? <IconButton icon="close" size={36} accessibilityLabel="Clear" onPress={() => setText('')} /> : null}
            <IconButton icon="arrow-up" variant="accent" size={44} accessibilityLabel={rows[0] ? rows[0].label : 'Start typing'} onPress={submit} />
          </View>
          {rows.length > 0 || problem ? (
            <View accessibilityLiveRegion="polite" style={{ paddingBottom: 6 }}>
              {problem?.kind === 'badLink' ? (
                <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
                  <InlineError message={problem.error} />
                </View>
              ) : null}
              {rows.map((r) => (
                <View key={r.key}>
                  <Divider inset={16} />
                  <ListRow icon={r.icon} label={r.label} sublabel={r.sublabel} onPress={() => done(r.go)} />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </LinearGradient>
      </TourTarget>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -spacing.screen, marginTop: 14 }} contentContainerStyle={{ paddingHorizontal: spacing.screen, gap: 8 }}>
        <TourTarget id="trips.newTrip">
          <Chip label="Plan a trip" icon="airplane-outline" onPress={() => onPlan()} />
        </TourTarget>
        <TourTarget id="trips.join">
          <Chip label="Join a trip" icon="key-outline" onPress={() => onJoin()} />
        </TourTarget>
        {onMoment ? <Chip label="Share a moment" icon="camera-outline" onPress={onMoment} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { borderRadius: 30, padding: 1.5 },
  box: { borderRadius: 28.5, overflow: 'hidden' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 16, paddingRight: 7, paddingVertical: 7 },
  orb: { width: 20, height: 20, borderRadius: 10, marginRight: 4 },
  input: { flex: 1, minWidth: 0, paddingVertical: 8, outlineStyle: 'none' } as object,
});
