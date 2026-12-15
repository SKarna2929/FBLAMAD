import { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

import { bubbleFor, hashString } from '@/logic/avatar';
import { paceFor, vibeFor } from '@/logic/vibes';
import type { TravelerProfile } from '@/models';

import { useTheme } from '@/theme/theme';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';

interface Props {
  profile: TravelerProfile;
  /** Hide the machine-readable strip (e.g. on small previews). */
  compact?: boolean;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function passNumber(uid: string): string {
  return `TWG-${hashString(uid).toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
}

function mrz(profile: TravelerProfile, pass: string): [string, string] {
  const clean = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '<');
  const parts = profile.displayName.trim().split(/\s+/);
  const first = clean(parts[0] ?? '');
  const last = clean(parts.slice(1).join('<'));
  const date = new Date(profile.createdAt);
  const line1 = `P<TWG${last ? `${last}<<${first}` : `<${first}`}`.padEnd(34, '<').slice(0, 34);
  const line2 = `${pass.replace('-', '')}<<${MONTHS[date.getMonth()]}${date.getFullYear()}<<${profile.pace.toUpperCase()}`
    .padEnd(34, '<')
    .slice(0, 34);
  return [line1, line2];
}

/** The traveler profile as a collectible boarding-pass/passport card. */
export function PassportCard({ profile, compact = false }: Props) {
  const { colors, type, isDark, radii, shadows } = useTheme();
  const glowId = `pass${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const pace = paceFor(profile.pace);
  const vibes = profile.vibes.map(vibeFor).filter((v) => v !== undefined);
  const pass = passNumber(profile.uid);
  const since = new Date(profile.createdAt);
  const [line1, line2] = mrz(profile, pass);
  const tint = bubbleFor(profile.avatar.bubble).colors[1];

  const summary = [
    `Traveler pass for ${profile.displayName}.`,
    `${pace.label} pace.`,
    vibes.length ? `Vibes: ${vibes.map((v) => v.label).join(', ')}.` : 'No vibes picked yet.',
    `Pass number ${pass.split('').join(' ')}.`,
  ].join(' ');

  return (
    <View
      accessible
      accessibilityRole="summary"
      accessibilityLabel={summary}
      style={[
        styles.card,
        {
          borderRadius: radii.xxl,
          borderColor: isDark ? 'rgba(255,255,255,0.08)' : colors.border,
          boxShadow: shadows.card,
        },
      ]}
    >
      <LinearGradient
        colors={isDark ? ['#26272D', '#141518'] : ['#FFFFFF', '#F2ECFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id={glowId} cx="88%" cy="8%" r="70%" fx="88%" fy="8%">
            <Stop offset="0" stopColor={tint} stopOpacity={isDark ? 0.34 : 0.55} />
            <Stop offset="1" stopColor={tint} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${glowId})`} />
        {/* Faint globe lines */}
        <Circle cx="96%" cy="40%" r="110" stroke={colors.text} strokeOpacity={0.06} strokeWidth={1} fill="none" />
        <Circle cx="96%" cy="40%" r="74" stroke={colors.text} strokeOpacity={0.06} strokeWidth={1} fill="none" />
        <Circle cx="96%" cy="40%" r="38" stroke={colors.text} strokeOpacity={0.06} strokeWidth={1} fill="none" />
      </Svg>

      <View style={styles.header}>
        <View style={styles.row}>
          <BrandMark size={26} />
          <Text style={[type.overline, { color: colors.text, marginLeft: 8 }]}>Together We Go</Text>
        </View>
        <Text style={[type.overline, { color: colors.accentText }]}>Traveler pass</Text>
      </View>

      <View style={[styles.row, { marginTop: 16 }]}>
        <Avatar config={profile.avatar} size={compact ? 84 : 104} ring={colors.accent} accessibilityLabel="" />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={[type.overline, { color: colors.subtle }]}>Name</Text>
          <Text style={[type.h1, { color: colors.text, marginTop: 2 }]} numberOfLines={1} adjustsFontSizeToFit>
            {profile.displayName}
          </Text>
          <View style={[styles.pacePill, { backgroundColor: colors.primary }]}>
            <Text style={styles.paceEmoji}>{pace.emoji}</Text>
            <Text style={[type.caption, { color: colors.onPrimary }]}>
              {pace.label} pace
            </Text>
          </View>
        </View>
      </View>

      <View style={[styles.metaRow, { borderColor: isDark ? 'rgba(255,255,255,0.08)' : colors.border }]}>
        <Meta label="Pass no." value={pass} />
        <Meta label="Since" value={`${MONTHS[since.getMonth()]} ${since.getFullYear()}`} />
        <Meta label="Trips" value="0" />
      </View>

      <View style={styles.routeRow}>
        <Svg width="100%" height={18}>
          <Path d="M4 9 H 2000" stroke={colors.subtle} strokeWidth={2} strokeDasharray="1 7" strokeLinecap="round" />
        </Svg>
        <View style={[styles.plane, { backgroundColor: isDark ? '#1C1D21' : '#FFFFFF' }]}>
          <Ionicons name="airplane" size={14} color={colors.accentText} />
        </View>
      </View>

      <Text style={[type.overline, { color: colors.subtle, marginBottom: 12 }]}>Travel vibes</Text>
      <View style={styles.stamps}>
        {vibes.length === 0 ? (
          <Text style={[type.bodySm, { color: colors.subtle }]}>No vibes yet — add some from your profile.</Text>
        ) : (
          vibes.map((v, i) => {
            const [c0, c1] = bubbleFor(v.bubble).colors;
            return (
              <View
                key={v.id}
                style={[
                  styles.stamp,
                  {
                    borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(22,20,26,0.12)',
                    transform: [{ rotate: `${[-3, 2.5, -1.5][i % 3]}deg` }],
                  },
                ]}
              >
                <LinearGradient colors={[c0, c1]} style={styles.stampDot}>
                  <Text style={{ fontSize: 15 }}>{v.emoji}</Text>
                </LinearGradient>
                <Text style={[type.caption, { color: colors.text, marginLeft: 8, marginRight: 4 }]}>{v.label}</Text>
              </View>
            );
          })
        )}
      </View>

      {compact ? null : (
        <View style={[styles.mrz, { backgroundColor: isDark ? 'rgba(0,0,0,0.28)' : 'rgba(22,20,26,0.04)' }]}>
          <Text style={[type.mono, { color: colors.subtle }]} numberOfLines={1} ellipsizeMode="clip">
            {line1}
          </Text>
          <Text style={[type.mono, { color: colors.subtle }]} numberOfLines={1} ellipsizeMode="clip">
            {line2}
          </Text>
        </View>
      )}
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={[type.micro, { color: colors.subtle }]}>{label}</Text>
      <Text style={[type.label, { color: colors.text, marginTop: 4 }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', padding: 20, borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
  pacePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 8,
  },
  paceEmoji: { fontSize: 12, marginRight: 4 },
  metaRow: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  routeRow: { marginTop: 16, marginBottom: 12, justifyContent: 'center' },
  plane: {
    position: 'absolute',
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '0deg' }],
  },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stamp: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 999,
    padding: 4,
    paddingRight: 8,
  },
  stampDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mrz: { marginTop: 16, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 12, gap: 2 },
});
