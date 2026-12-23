import { Fragment, ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { GlowOrb, LoadingView } from '@/components/EmptyState';
import { PressableScale } from '@/components/PressableScale';
import { Screen, SectionTitle } from '@/components/Screen';
import { paceFor, vibeFor } from '@/logic/vibes';
import type { RootStackParamList } from '@/navigation/types';
import { deleteAccount } from '@/services/accountService';
import { confirmAction } from '@/services/dialog';
import { errorMessage } from '@/services/me';
import { useAuthStore } from '@/stores/authStore';
import { useProfileStore } from '@/stores/profileStore';
import { toast } from '@/stores/toastStore';
import { riseIn, settleIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { useMyTrips } from '@/viewmodels/useTrips';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Profile: who you are, how you like to travel, and the app's settings — in that order, as calm
 * lists. Your avatar and name lead; three quiet numbers sum up your trips; everything else is a
 * plain row with a chevron.
 */
export default function ProfileScreen() {
  useScreenTips('profile');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, type } = useTheme();
  const profile = useProfileStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const mode = useAuthStore((s) => s.mode);
  const signOut = useAuthStore((s) => s.signOut);
  const trips = useMyTrips();
  const [deleting, setDeleting] = useState(false);

  // Kept up until sign-out finishes, so nobody taps into an account that's half gone.
  if (deleting) return <Farewell name={profile?.displayName} />;
  if (!profile) return <LoadingView label="Loading your profile…" />;

  const since = new Date(profile.createdAt);
  const upcoming = trips.filter((t) => t.stage === 'dream' || t.stage === 'plan').length;
  const done = trips.filter((t) => t.stage === 'remember').length;
  const vibes = profile.vibes.map(vibeFor).filter((v) => v !== undefined);
  const pace = paceFor(profile.pace);

  const onSignOut = async () => {
    const ok = await confirmAction(
      'Sign out?',
      mode === 'demo' ? 'Your demo account stays on this device, so you can sign back in anytime.' : 'You can sign back in anytime with your email.',
      'Sign out',
    );
    if (ok) await signOut();
  };

  const onDelete = async () => {
    const ok = await confirmAction(
      'Delete your account?',
      `This can’t be undone. Your profile, messages, posts, swipes, vetoes and needs are deleted${mode === 'demo' ? '' : ' for everyone'}. Trips you organize go to another traveler; trips with only you are deleted. Shared expenses stay, without your name.`,
      'Delete account',
    );
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteAccount();
      toast('Your account is deleted.');
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen tabInset ambient={false}>
      {/* Who you are */}
      <View style={styles.identity}>
        <View>
          <Avatar config={profile.avatar} size={112} framing="head" ring={colors.border} accessibilityLabel="Your avatar" />
          <PressableScale
            onPress={() => navigation.navigate('EditAvatar')}
            accessibilityRole="button"
            accessibilityLabel="Edit your avatar"
            hitSlop={8}
            scaleTo={0.9}
            style={[styles.edit, { backgroundColor: colors.primary, borderColor: colors.bg }]}
          >
            <Ionicons name="pencil" size={16} color={colors.onPrimary} />
          </PressableScale>
        </View>
        <Text accessibilityRole="header" style={[type.display, { color: colors.text, marginTop: 20, textAlign: 'center' }]}>
          {profile.displayName}
        </Text>
        <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4, textAlign: 'center' }]}>
          Traveling with the crew since {MONTHS[since.getMonth()]} {since.getFullYear()}
        </Text>
      </View>

      {/* Your trips at a glance */}
      <Card style={{ marginTop: 32 }}>
        <View style={styles.stats}>
          <Stat value={trips.length} label={trips.length === 1 ? 'Trip' : 'Trips'} />
          <View style={[styles.statRule, { backgroundColor: colors.border }]} />
          <Stat value={upcoming} label="Coming up" />
          <View style={[styles.statRule, { backgroundColor: colors.border }]} />
          <Stat value={done} label="Remembered" />
        </View>
      </Card>

      {/* How you travel */}
      <SectionTitle title="Travel style" action={{ label: 'Edit', onPress: () => navigation.navigate('EditVibes') }} />
      <View style={styles.chips}>
        {vibes.map((v) => (
          <View key={v.id} style={[styles.chip, { backgroundColor: colors.surfaceRaised }]}>
            <Text style={[type.label, { color: colors.text }]}>
              {v.emoji}  {v.label}
            </Text>
          </View>
        ))}
        <View style={[styles.chip, { borderWidth: 1, borderColor: colors.border }]}>
          <Text style={[type.label, { color: colors.text }]}>
            {pace.emoji}  {pace.label} pace
          </Text>
        </View>
      </View>

      <SectionTitle title="Settings" />
      <List
        rows={[
          { icon: 'contrast-outline', label: 'Display & accessibility', onPress: () => navigation.navigate('Preferences') },
          { icon: 'accessibility-outline', label: 'My needs', value: 'Private', onPress: () => navigation.navigate('Needs') },
          { icon: 'help-buoy-outline', label: 'Help & features', onPress: () => navigation.navigate('Help') },
          { icon: 'ban-outline', label: 'Blocked people', onPress: () => navigation.navigate('BlockedPeople') },
          { icon: 'shield-checkmark-outline', label: 'Privacy Policy', onPress: () => navigation.navigate('PrivacyPolicy') },
          { icon: 'reader-outline', label: 'Terms of Use', onPress: () => navigation.navigate('Terms') },
          { icon: 'document-text-outline', label: 'Credits & licenses', onPress: () => navigation.navigate('Credits') },
        ]}
      />

      <SectionTitle title="Account" />
      <List
        rows={[
          { icon: 'mail-outline', label: 'Email', value: user?.email ?? '—' },
          { icon: mode === 'demo' ? 'phone-portrait-outline' : 'cloud-done-outline', label: 'Saved', value: mode === 'demo' ? 'On this phone (demo)' : 'Synced to the cloud' },
          { icon: 'log-out-outline', label: 'Sign out', onPress: onSignOut, danger: true },
          { icon: 'trash-outline', label: 'Delete account', onPress: onDelete, danger: true },
        ]}
      />

      <Text style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 32 }]}>
        Atlas · version {Constants.expoConfig?.version ?? '1.0.0'}
        {'\n'}Avatars: “Avataaars” by Pablo Stanley, via DiceBear
      </Text>
    </Screen>
  );
}

/** Shown while the account is being deleted. */
function Farewell({ name }: { name?: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={[styles.farewell, { backgroundColor: colors.bg }]} accessible accessibilityLiveRegion="polite" accessibilityLabel="Deleting your account">
      <Animated.View entering={settleIn()}>
        <GlowOrb icon="airplane-outline" />
      </Animated.View>
      <Animated.View entering={riseIn(120)}>
        <Text style={[type.display, { color: colors.text, marginTop: 24, textAlign: 'center' }]}>Safe travels{name ? `,\n${name}` : ''}</Text>
      </Animated.View>
      <Animated.View entering={riseIn(220)}>
        <Text style={[type.body, { color: colors.subtle, marginTop: 8, textAlign: 'center' }]}>Deleting your account…</Text>
      </Animated.View>
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={[type.h1, { color: colors.text }]}>{value}</Text>
      <Text style={[type.caption, { color: colors.subtle, marginTop: 2, textAlign: 'center' }]}>{label}</Text>
    </View>
  );
}

interface RowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
}

/** The settings rows the profile tips point at. */
function withTip(label: string, row: ReactNode): ReactNode {
  if (label === 'Display & accessibility') return <TourTarget id="profile.display">{row}</TourTarget>;
  if (label === 'My needs') return <TourTarget id="profile.needs">{row}</TourTarget>;
  if (label === 'Help & features') return <TourTarget id="profile.help">{row}</TourTarget>;
  return row;
}

/** A grouped list: one white card, hairlines between rows that start under the text. */
function List({ rows }: { rows: RowProps[] }) {
  const { colors } = useTheme();
  return (
    <Card padded={false}>
      {rows.map((r, i) => (
        <Fragment key={r.label}>
          {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
          {withTip(r.label, <Row {...r} />)}
        </Fragment>
      ))}
    </Card>
  );
}

function Row({ icon, label, value, onPress, danger }: RowProps) {
  const { colors, type, touch } = useTheme();
  const fg = danger ? colors.danger : colors.text;
  const content = (
    <View style={[styles.row, { minHeight: Math.max(56, touch + 8) }]}>
      <Ionicons name={icon} size={22} color={fg} />
      <Text style={[type.body, { color: fg, flex: 1, marginLeft: 16 }]}>{label}</Text>
      {value ? (
        <Text style={[type.bodySm, { color: colors.subtle, maxWidth: '55%', textAlign: 'right' }]} numberOfLines={2}>
          {value}
        </Text>
      ) : null}
      {onPress && !danger ? <Ionicons name="chevron-forward" size={18} color={colors.subtle} style={{ marginLeft: 8 }} /> : null}
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={`${label}: ${value ?? ''}`}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale onPress={onPress} scaleTo={0.99} feedback="select" accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label}>
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  farewell: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  identity: { alignItems: 'center', marginTop: 32 },
  edit: { position: 'absolute', right: 0, bottom: 2, width: 36, height: 36, borderRadius: 18, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center' },
  statRule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 58 },
});
