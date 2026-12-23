import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Avatar } from '@/components/Avatar';
import { ContentActionsSheet } from '@/components/ContentActionsSheet';
import { EmptyState } from '@/components/EmptyState';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen, SectionTitle } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { IconButton } from '@/components/IconButton';
import { clockOf, formatTime, todayIso } from '@/logic/dates';
import { groupStory } from '@/logic/storyBoard';
import { burnCopy, burnStatus } from '@/logic/tripBurn';
import type { StoryItem } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { deleteMemory } from '@/services/storyService';
import { covers } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import { nameOf, TripData, useTripData } from '@/viewmodels/useTripData';

/** Everyone's photos, check-ins and notes — auto-sorted into "Day 2 · Trastevere" chapters. */
export default function StoryBoardScreen({ navigation, route }: RootScreenProps<'StoryBoard'>) {
  useScreenTips('storyBoard');
  const data = useTripData(route.params.tripId);
  const days = useMemo(() => (data ? groupStory(data.posts, data.trip) : []), [data]);
  if (!data) return null;
  const burn = burnStatus(data.trip, todayIso());

  return (
    <Screen>
      <TopBar title="Story Board" subtitle={data.trip.name} right={<IconButton icon="share-social-outline" accessibilityLabel="Share a recap" onPress={() => navigation.navigate('Recap', { tripId: data.trip.id })} size={44} variant="accent" />} />
      <TourTarget id="storyBoard.add" style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        <PrimaryButton label="Photo" icon="camera-outline" size="md" style={{ flex: 1 }} onPress={() => navigation.navigate('AddMemory', { tripId: data.trip.id, kind: 'photo' })} />
        <PrimaryButton label="Check in" icon="location-outline" size="md" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('AddMemory', { tripId: data.trip.id, kind: 'checkin' })} />
        <PrimaryButton label="Note" icon="create-outline" size="md" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('AddMemory', { tripId: data.trip.id, kind: 'note' })} />
      </TourTarget>
      {data.posts.length > 0 && data.trip.endDate < todayIso() ? <InlineError tone="info" message={`Trip Burn: ${burnCopy(burn)}${data.trip.burn.keepStoryBoard ? ' · the Story Board itself is kept.' : '.'}`} /> : null}
      {days.length === 0 ? (
        <TourTarget id="storyBoard.board">
          <EmptyState icon="images-outline" title="No memories yet" message="Photos, check-ins and notes from everyone land here, sorted by day and place." />
        </TourTarget>
      ) : (
        days.map((d, i) => {
          const block = (
          <View key={d.day}>
            <SectionTitle title={d.title} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {d.items.map((p) => (
                <Tile key={p.id} post={p} data={data} />
              ))}
            </View>
          </View>
          );
          return i === 0 ? (
            <TourTarget key={d.day} id="storyBoard.board">
              {block}
            </TourTarget>
          ) : (
            block
          );
        })
      )}
    </Screen>
  );
}

function Tile({ post, data }: { post: StoryItem; data: TripData }) {
  const { colors, type } = useTheme();
  const author = data.memberByUid.get(post.authorUid);
  const canDelete = post.authorUid === data.uid || data.isOrganizer;
  const img = post.thumbBase64 ? { uri: `data:image/jpeg;base64,${post.thumbBase64}` } : post.coverKey ? covers[post.coverKey] : null;
  const label = `${post.kind === 'photo' ? 'Photo' : post.kind === 'checkin' ? 'Check-in' : 'Note'} by ${nameOf(data, post.authorUid)} at ${formatTime(clockOf(post.takenAt))}${post.placeName ? `, ${post.placeName}` : ''}. ${post.caption ?? ''}`;

  const mine = post.authorUid === data.uid;
  const [open, setOpen] = useState(false);
  const onLong = () => {
    haptic.select();
    setOpen(true);
  };

  return (
    <>
    <Pressable onLongPress={onLong} accessibilityRole="image" accessibilityLabel={label} accessibilityHint={mine ? 'Long press for options' : 'Long press to report, block and more'} accessibilityActions={[{ name: 'longpress', label: 'Post options' }]} onAccessibilityAction={onLong} style={{ width: post.kind === 'photo' ? '48%' : '100%', borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
      {img ? <Image source={img} style={{ width: '100%', aspectRatio: 4 / 5 }} contentFit="cover" accessible={false} alt="" /> : null}
      <View style={{ padding: 12 }}>
        {post.kind === 'checkin' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="location" size={16} color={colors.accentText} style={{ marginRight: 8 }} />
            <Text style={[type.h3, { color: colors.text, flex: 1 }]}>{post.placeName ?? 'Somewhere secret'}</Text>
          </View>
        ) : null}
        {post.caption ? (
          <Text style={[post.kind === 'note' ? type.body : type.bodySm, { color: colors.text, marginTop: post.kind === 'checkin' ? 4 : 0 }]} numberOfLines={post.kind === 'photo' ? 2 : 6}>
            {post.kind === 'note' ? `“${post.caption}”` : post.caption}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
          {author ? <Avatar config={author.avatar} size={22} framing="head" accessibilityLabel="" /> : null}
          <Text style={[type.caption, { color: colors.subtle, marginLeft: 8, flex: 1 }]} numberOfLines={1}>
            {nameOf(data, post.authorUid)} · {formatTime(clockOf(post.takenAt))}
            {post.kind === 'photo' && post.placeName ? ` · ${post.placeName}` : ''}
          </Text>
        </View>
      </View>
    </Pressable>
    {open ? (
      <ContentActionsSheet
        target={{ tripId: data.trip.id, coll: 'posts', id: post.id, authorUid: post.authorUid }}
        noun="post"
        authorName={nameOf(data, post.authorUid)}
        mine={mine}
        actions={canDelete ? [{ icon: 'trash-outline', label: 'Delete post', danger: true, confirm: 'It disappears for everyone.', onPress: () => deleteMemory(data.trip, post) }] : []}
        onClose={() => setOpen(false)}
      />
    ) : null}
    </>
  );
}
