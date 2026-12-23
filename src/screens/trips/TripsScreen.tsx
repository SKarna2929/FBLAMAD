import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Chip } from '@/components/Chip';
import { ActivitySheet } from '@/components/home/ActivitySheet';
import { AskBar } from '@/components/home/AskBar';
import { HomeHeader } from '@/components/home/HomeHeader';
import { StoryRow } from '@/components/home/StoryRow';
import { StoryViewer } from '@/components/home/StoryViewer';
import { TripPost } from '@/components/home/TripPost';
import { InviteCard } from '@/components/InviteCard';
import { Divider, ListRow } from '@/components/ListRow';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PressableScale } from '@/components/PressableScale';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { useDataStore } from '@/data/session';
import { DEFAULT_AVATAR } from '@/logic/avatar';
import { Activity, StoryPerson } from '@/logic/homeFeed';
import { matchesFilter, TRIP_FILTERS, TripFilter } from '@/logic/lifecycle';
import type { RootStackParamList } from '@/navigation/types';
import { toggleLike } from '@/services/feedService';
import { errorMessage } from '@/services/me';
import { useAuthStore } from '@/stores/authStore';
import { useHomeStore } from '@/stores/homeStore';
import { useProfileStore } from '@/stores/profileStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/toastStore';
import { covers } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import { useHomeFeed } from '@/viewmodels/useHomeFeed';
import { useCurrentTrip } from '@/viewmodels/useTrips';

const EMPTY_COPY: Record<TripFilter, string> = {
  all: 'No trips yet',
  upcoming: 'Nothing coming up',
  ongoing: 'No trip in progress',
  past: 'No past trips yet',
};

const FILTER_ICONS: Record<TripFilter, keyof typeof Ionicons.glyphMap> = {
  all: 'apps',
  upcoming: 'time-outline',
  ongoing: 'walk-outline',
  past: 'checkmark-done-outline',
};

type OpenSheet = 'menu' | 'activity' | 'filter' | 'invite' | 'post';

/**
 * Home, as a small social feed made only of what the crew really did: their stories across the top,
 * one bar to go anywhere, then every trip as a post to open, share, talk about and love.
 */
export default function TripsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, type } = useTheme();
  const profile = useProfileStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  // The intro (after sign-up) goes first; only one set runs at a time, so 'trips' waits for it.
  useScreenTips('intro');
  useScreenTips('trips');
  const ready = useDataStore((s) => s.ready);
  const setCurrent = useSettingsStore((s) => s.setCurrentTrip);
  const markStoriesSeen = useHomeStore((s) => s.markStoriesSeen);
  const markActivitySeen = useHomeStore((s) => s.markActivitySeen);
  const { trips, bundles, people, activity, unseen, uid, now } = useHomeFeed();
  const current = useCurrentTrip()?.trip ?? null;
  const [filter, setFilter] = useState<TripFilter>('all');
  // The trip a sheet is about is kept while the sheet closes, so it doesn't empty on its way out.
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [aboutId, setAboutId] = useState<string | null>(null);
  const [newSince, setNewSince] = useState(0);
  const [viewer, setViewer] = useState<{ people: StoryPerson[]; uid: string } | null>(null);

  const first = (profile?.displayName ?? user?.displayName ?? 'Traveler').split(/\s+/)[0];
  const shown = trips.filter((t) => matchesFilter(t.stage, filter));
  const openTrips = trips.filter((t) => t.stage !== 'remember').map((t) => t.trip);
  // The trip my tabs show comes first wherever one has to be picked.
  const byCurrent = [...openTrips].sort((a, b) => Number(b.id === current?.id) - Number(a.id === current?.id));
  const invitable = byCurrent.length > 0 ? byCurrent : trips.map((t) => t.trip);
  const about = trips.find((t) => t.trip.id === aboutId) ?? null;
  const count = (f: TripFilter) => trips.filter((t) => matchesFilter(t.stage, f)).length;
  const filterLabel = TRIP_FILTERS.find((f) => f.id === filter)?.label ?? 'All';

  const close = () => setSheet(null);
  const show = (which: OpenSheet, tripId?: string) => {
    if (tripId) setAboutId(tripId);
    setSheet(which);
  };
  const go = (to: () => void) => {
    close();
    to();
  };

  const open = (tripId: string) => {
    setCurrent(tripId);
    navigation.navigate('TripOverview', { tripId });
  };
  const chat = (tripId: string) => {
    setCurrent(tripId);
    navigation.navigate('Tabs', { screen: 'Feed' });
  };
  const board = (tripId: string) => navigation.navigate('StoryBoard', { tripId });
  const plan = (place?: string) => navigation.navigate('CreateTrip', place ? { place } : undefined);
  const join = (code?: string) => navigation.navigate('JoinTrip', code ? { code } : undefined);
  const addPhoto = current ? () => navigation.navigate('AddMemory', { tripId: current.id, kind: 'photo' }) : undefined;

  const love = (tripId: string) => {
    try {
      toggleLike(tripId);
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
    }
  };
  const follow = (tripId: string, name: string) => {
    setCurrent(tripId);
    toast(`Plan, Budget and Feed now show ${name}.`);
  };

  const openActivity = () => {
    setNewSince(useHomeStore.getState().activitySeenAt[uid] ?? 0);
    markActivitySeen(uid, Date.now());
    show('activity');
  };
  const openItem = (a: Activity) =>
    go(() => {
      if (a.kind === 'message') chat(a.tripId);
      else if (a.kind === 'expense' && a.refId) navigation.navigate('ExpenseDetail', { tripId: a.tripId, expenseId: a.refId });
      else if (a.kind === 'joined' || a.tripLove) open(a.tripId);
      else board(a.tripId);
    });

  const onSeen = useCallback((postId: string) => markStoriesSeen(uid, [postId]), [markStoriesSeen, uid]);
  const closeViewer = useCallback(() => setViewer(null), []);

  return (
    <Screen tabInset>
      <HomeHeader
        avatar={profile?.avatar ?? DEFAULT_AVATAR}
        unseen={unseen}
        onProfile={() => navigation.navigate('Tabs', { screen: 'Profile' })}
        onMenu={() => show('menu')}
        onActivity={openActivity}
      />

      {trips.length > 0 ? (
        <TourTarget id="trips.stories" style={{ marginTop: 20 }}>
          <StoryRow
            people={people}
            onInvite={() => show('invite', invitable[0].id)}
            onAdd={() => addPhoto?.()}
            onOpen={(who) => setViewer({ people: people.filter((p) => p.posts.length > 0), uid: who })}
            onChat={(p) => chat(p.tripId)}
          />
        </TourTarget>
      ) : null}

      <AskBar firstName={first} trips={trips.map((t) => t.trip)} openTrips={byCurrent} onTrip={open} onPlan={plan} onJoin={join} onLink={(tripId, url) => navigation.navigate('AddCard', { tripId, mode: 'link', url })} onMoment={addPhoto} />
      <OfflineBanner />

      {trips.length > 0 ? (
        <>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[type.h1, { color: colors.text, flex: 1 }]}>
              Your trips
            </Text>
            <TourTarget id="trips.filters">
              <PressableScale
                onPress={() => show('filter')}
                accessibilityRole="button"
                accessibilityLabel={`Showing ${filterLabel.toLowerCase()} trips`}
                accessibilityHint="Choose which trips to show"
                style={[styles.dropdown, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[type.label, { color: colors.text }]}>{filterLabel}</Text>
                <Ionicons name="chevron-down" size={16} color={colors.text} style={{ marginLeft: 6 }} />
              </PressableScale>
            </TourTarget>
          </View>

          {shown.length > 0 ? (
            <View style={{ gap: 20, marginTop: 14 }}>
              {shown.map((t, i) => {
                const id = t.trip.id;
                const bundle = bundles.get(id);
                return bundle ? (
                  <TripPost
                    key={id}
                    summary={t}
                    bundle={bundle}
                    uid={uid}
                    now={now}
                    current={id === current?.id}
                    tour={i === 0}
                    onOpen={() => open(id)}
                    onFollow={() => follow(id, t.trip.name)}
                    onMore={() => show('post', id)}
                    onShare={() => (t.stage === 'remember' ? navigation.navigate('Recap', { tripId: id }) : show('invite', id))}
                    onChat={() => chat(id)}
                    onLove={() => love(id)}
                  />
                ) : null;
              })}
            </View>
          ) : ready ? (
            <View style={[styles.emptyFilter, { borderColor: colors.outline }]}>
              <Text style={[type.h3, { color: colors.text }]}>{EMPTY_COPY[filter]}</Text>
              <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>Trips move from upcoming to ongoing to past on their own as the dates arrive.</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {ready && trips.length === 0 ? (
        <View style={{ marginTop: 32 }}>
          <PhotoFan />
          <Text accessibilityRole="header" style={[type.h1, { color: colors.text, textAlign: 'center', marginTop: 24 }]}>
            Plan your next escape together
          </Text>
          <Text style={[type.body, { color: colors.subtle, marginTop: 8, textAlign: 'center' }]}>Create a trip and share its code, or join a friend’s trip with theirs. Your crew’s stories show up here.</Text>
          <View style={{ gap: 12, marginTop: 24 }}>
            <PrimaryButton label="Create a trip" trailingIcon="arrow-forward" onPress={() => plan()} />
            <PrimaryButton label="Join with a code" icon="key-outline" variant="secondary" onPress={() => join()} />
          </View>
        </View>
      ) : null}

      <Sheet visible={sheet === 'menu'} onClose={close} title="Menu">
        <ListRow icon="add" label="New trip" sublabel="Pick a place and dates, then invite the crew" onPress={() => go(() => plan())} />
        <Divider />
        <ListRow icon="key-outline" label="Join with a code" sublabel="Got a 6-character invite code?" onPress={() => go(() => join())} />
        <Divider />
        <ListRow icon="person-circle-outline" label="Profile and settings" onPress={() => go(() => navigation.navigate('Tabs', { screen: 'Profile' }))} />
        <Divider />
        <ListRow icon="help-circle-outline" label="Help" onPress={() => go(() => navigation.navigate('Help'))} />
      </Sheet>

      <Sheet visible={sheet === 'filter'} onClose={close} title="Show trips">
        {TRIP_FILTERS.map((f, i) => (
          <View key={f.id}>
            {i > 0 ? <Divider /> : null}
            <ListRow
              icon={FILTER_ICONS[f.id]}
              label={f.label}
              sublabel={`${count(f.id)} ${count(f.id) === 1 ? 'trip' : 'trips'}${filter === f.id ? ', showing now' : ''}`}
              right={filter === f.id ? <Ionicons name="checkmark" size={22} color={colors.text} /> : <View />}
              onPress={() => go(() => setFilter(f.id))}
            />
          </View>
        ))}
      </Sheet>

      <Sheet visible={sheet === 'invite'} onClose={close} title="Invite friends" subtitle={about ? `Anyone with this code can join ${about.trip.name}.` : undefined}>
        {invitable.length > 1 ? (
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {invitable.map((t) => (
              <Chip key={t.id} label={t.name} role="radio" selected={t.id === aboutId} onPress={() => setAboutId(t.id)} style={{ maxWidth: '100%' }} />
            ))}
          </View>
        ) : null}
        {about ? <InviteCard code={about.trip.inviteCode} name={about.trip.name} /> : null}
      </Sheet>

      <Sheet visible={sheet === 'post'} onClose={close} title={about?.trip.name ?? 'Trip'} subtitle={about?.trip.destination}>
        {about ? (
          <>
            <ListRow icon="map-outline" label="Open trip" onPress={() => go(() => open(about.trip.id))} />
            <Divider />
            <ListRow icon="images-outline" label="Story Board" sublabel="Everyone’s photos, check-ins and notes" onPress={() => go(() => board(about.trip.id))} />
            <Divider />
            <ListRow icon="camera-outline" label="Add a photo" onPress={() => go(() => navigation.navigate('AddMemory', { tripId: about.trip.id, kind: 'photo' }))} />
            <Divider />
            <ListRow icon="share-social-outline" label="Share a recap" sublabel="To Instagram, WhatsApp, X and more" onPress={() => go(() => navigation.navigate('Recap', { tripId: about.trip.id }))} />
            <Divider />
            <ListRow icon="settings-outline" label="Trip settings" onPress={() => go(() => navigation.navigate('TripSettings', { tripId: about.trip.id }))} />
          </>
        ) : null}
      </Sheet>

      <ActivitySheet visible={sheet === 'activity'} onClose={close} activity={activity} newSince={newSince} now={now} onOpen={openItem} />
      {viewer ? <StoryViewer people={viewer.people} startUid={viewer.uid} bundles={bundles} uid={uid} now={now} onSeen={onSeen} onClose={closeViewer} /> : null}
    </Screen>
  );
}

/** Three of the app's own cover photos, fanned out — the empty home's invitation to start. */
function PhotoFan() {
  const { shadows } = useTheme();
  return (
    <View style={styles.fan} aria-hidden>
      <Image source={covers.amalfi} style={[styles.fanSide, { transform: [{ rotate: '-9deg' }], boxShadow: shadows.soft }]} contentFit="cover" alt="" />
      <Image source={covers.maldives} style={[styles.fanSide, { transform: [{ rotate: '9deg' }], boxShadow: shadows.soft }]} contentFit="cover" alt="" />
      <Image source={covers.kyoto} style={[styles.fanCenter, { boxShadow: shadows.card }]} contentFit="cover" alt="" />
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', marginTop: 28 },
  dropdown: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 18, borderRadius: 24, borderWidth: 1 },
  emptyFilter: { padding: 16, borderRadius: 28, borderWidth: 1, borderStyle: 'dashed', marginTop: 16 },
  fan: { height: 184, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 64 },
  fanSide: { width: 104, height: 144, borderRadius: 24 },
  fanCenter: { position: 'absolute', width: 124, height: 176, borderRadius: 28 },
});
