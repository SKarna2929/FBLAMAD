import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { cancelAnimation, Easing, SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Avatar } from '@/components/Avatar';
import { ContentActionsSheet } from '@/components/ContentActionsSheet';
import { IconButton } from '@/components/IconButton';
import { usePlacePhoto } from '@/components/PlacePhoto';
import { useTourBlock } from '@/components/tour/useTourBlock';
import { PHOTO_SCRIM } from '@/components/tripLook';
import { firstName, likersOf, lovedLine, StoryPerson, storyReply, timeAgo, TripBundle } from '@/logic/homeFeed';
import type { StoryItem } from '@/models';
import { postMessage, toggleLike } from '@/services/feedService';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { isBlocked } from '@/services/safetyService';
import { sand } from '@/theme/colors';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { storyPhoto } from './StoryRow';

const STORY_MS = 6000;
const TOP_SCRIM = ['rgba(20,15,10,0.72)', 'rgba(20,15,10,0)'] as const;

interface Props {
  /** The people with something to show, in row order, as they were when the viewer opened. */
  people: StoryPerson[];
  startUid: string;
  bundles: Map<string, TripBundle>;
  uid: string;
  now: number;
  onSeen: (postId: string) => void;
  onClose: () => void;
}

/**
 * Full-screen stories. They move on by themselves every few seconds; tap the right or left side to
 * go on or back, hold to pause. With calm motion or a screen reader nothing moves until you say so.
 */
export function StoryViewer({ people, startUid, bundles, uid, now, onSeen, onClose }: Props) {
  const { colors, type, touch } = useTheme();
  const insets = useSafeAreaInsets();
  const calm = useCalmMotion();
  const reader = useScreenReader();
  useTourBlock(true);

  const [at, setAt] = useState(() => ({ person: Math.max(0, people.findIndex((p) => p.uid === startUid)), post: 0 }));
  const [held, setHeld] = useState(false);
  const [paused, setPaused] = useState(false);
  const [typing, setTyping] = useState(false);
  /** The report and block menu. The story waits while it's open. */
  const [menu, setMenu] = useState(false);
  const [reply, setReply] = useState('');
  /** What just happened. Said here because the app's toasts would show up behind this screen. */
  const [note, setNote] = useState('');
  const progress = useSharedValue(0);

  const person = people[at.person];
  const post = person?.posts[at.post];
  const auto = !calm && !reader;
  const running = auto && !held && !paused && !typing && !menu && reply === '';

  const next = useCallback(() => {
    setReply('');
    setNote('');
    if (!person) return onClose();
    if (at.post < person.posts.length - 1) setAt({ person: at.person, post: at.post + 1 });
    else if (at.person < people.length - 1) setAt({ person: at.person + 1, post: 0 });
    else onClose();
  }, [at, person, people.length, onClose]);

  const back = () => {
    setReply('');
    setNote('');
    if (at.post > 0) setAt({ person: at.person, post: at.post - 1 });
    else if (at.person > 0) setAt({ person: at.person - 1, post: people[at.person - 1].posts.length - 1 });
    else progress.set(0);
  };

  const postId = post?.id;
  useEffect(() => {
    if (postId) onSeen(postId);
  }, [postId, onSeen]);

  // A new story starts its bar from empty; this runs before the timer below.
  useEffect(() => {
    progress.set(auto ? 0 : 1);
  }, [at, auto, progress]);

  useEffect(() => {
    if (!running) return;
    const left = Math.max(1, (1 - progress.get()) * STORY_MS);
    progress.set(
      withTiming(1, { duration: left, easing: Easing.linear }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(next);
      }),
    );
    return () => cancelAnimation(progress);
  }, [running, next, progress]);

  if (!person || !post) return null;
  const bundle = bundles.get(post.tripId);
  const likers = bundle ? likersOf(bundle.members, post.id) : [];
  const loved = likers.some((m) => m.uid === uid);
  const line = lovedLine(likers, uid);
  const name = person.me ? 'You' : person.name;

  const attempt = (act: () => void) => {
    try {
      act();
    } catch (e) {
      haptic.warn();
      setNote(errorMessage(e));
    }
  };
  const send = () => {
    const text = storyReply(post, person.name, reply);
    if (!text || !bundle) return;
    attempt(() => {
      postMessage(bundle.trip, text);
      setReply('');
      haptic.success();
      setNote(`Sent to the ${bundle.trip.name} chat.`);
    });
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: sand.ink }}>
        <View style={{ flex: 1 }} accessibilityViewIsModal role="dialog" aria-label={`${person.me ? 'Your' : `${person.name}’s`} story`}>
          <Backdrop post={post} />
          <LinearGradient colors={TOP_SCRIM} style={styles.topScrim} pointerEvents="none" />
          <LinearGradient colors={PHOTO_SCRIM} style={styles.bottomScrim} pointerEvents="none" />

          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            <Pressable style={{ flex: 1 }} onPress={back} onLongPress={() => setHeld(true)} onPressOut={() => setHeld(false)} delayLongPress={180} accessibilityRole="button" accessibilityLabel="Previous" />
            <Pressable style={{ flex: 2 }} onPress={next} onLongPress={() => setHeld(true)} onPressOut={() => setHeld(false)} delayLongPress={180} accessibilityRole="button" accessibilityLabel="Next" />
          </View>

          <View pointerEvents="box-none" style={{ paddingTop: Math.max(insets.top, 12) + 4, paddingHorizontal: 16 }}>
            <View aria-hidden style={{ flexDirection: 'row', gap: 4 }}>
              {person.posts.map((p, i) => (
                <Bar key={p.id} state={i < at.post ? 'done' : i === at.post ? 'now' : 'next'} progress={progress} />
              ))}
            </View>
            <View pointerEvents="box-none" style={styles.head}>
              <Avatar config={person.avatar} size={40} framing="head" accessibilityLabel="" />
              <View pointerEvents="none" style={{ flex: 1, marginLeft: 10 }}>
                <Text numberOfLines={1} style={[type.label, { color: colors.onPhoto }]}>
                  {name}
                </Text>
                <Text numberOfLines={1} style={[type.caption, { color: colors.onPhotoSubtle }]}>
                  {[timeAgo(post.createdAt, now), bundle?.trip.name].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {person.me ? null : <IconButton icon="ellipsis-horizontal" variant="glass" size={44} accessibilityLabel={`Report or block ${person.name}`} onPress={() => setMenu(true)} style={{ marginRight: auto ? 8 : 0 }} />}
              {auto ? <IconButton icon={paused ? 'play' : 'pause'} variant="glass" size={44} accessibilityLabel={paused ? 'Play' : 'Pause'} onPress={() => setPaused((p) => !p)} /> : null}
              <IconButton icon="close" variant="glass" size={44} accessibilityLabel="Close stories" onPress={onClose} style={{ marginLeft: 8 }} />
            </View>
          </View>

          <View pointerEvents="none" style={styles.words}>
            <Words post={post} />
          </View>

          <View pointerEvents="box-none" style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 16) }}>
            {line ? <Text style={[type.caption, { color: colors.onPhoto, marginBottom: 10 }]}>{line}</Text> : null}
            {note ? (
              <Text accessibilityLiveRegion="polite" style={[type.label, { color: colors.onPhoto, marginBottom: 10 }]}>
                {note}
              </Text>
            ) : null}
            {person.me ? null : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={[styles.reply, { minHeight: touch, backgroundColor: colors.photoGlass, borderColor: colors.onPhotoSubtle }]}>
                  <TextInput
                    value={reply}
                    onChangeText={setReply}
                    onFocus={() => setTyping(true)}
                    onBlur={() => setTyping(false)}
                    onSubmitEditing={send}
                    placeholder={`Reply to ${firstName(person.name)}`}
                    placeholderTextColor={colors.onPhotoSubtle}
                    accessibilityLabel={`Reply to ${firstName(person.name)} in the group chat`}
                    maxLength={400}
                    returnKeyType="send"
                    style={[type.body, styles.input, { color: colors.onPhoto }]}
                  />
                </View>
                {reply.trim() ? (
                  <IconButton icon="arrow-up" variant="photo" accessibilityLabel="Send to the group chat" onPress={send} />
                ) : (
                  <IconButton
                    icon={loved ? 'heart' : 'heart-outline'}
                    variant={loved ? 'photo' : 'glass'}
                    accessibilityLabel={loved ? 'Remove your love' : `Love this ${post.kind === 'checkin' ? 'check-in' : post.kind}`}
                    onPress={() => attempt(() => toggleLike(post.tripId, post.id))}
                  />
                )}
              </View>
            )}
          </View>
        </View>
        {menu ? (
          <ContentActionsSheet
            target={{ tripId: post.tripId, coll: 'posts', id: post.id, authorUid: post.authorUid }}
            noun="post"
            authorName={person.name}
            mine={false}
            actions={[]}
            onClose={() => {
              setMenu(false);
              if (isBlocked(post.authorUid)) onClose();
            }}
          />
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Bar({ state, progress }: { state: 'done' | 'now' | 'next'; progress: SharedValue<number> }) {
  const { colors } = useTheme();
  const fill = useAnimatedStyle(() => ({ width: `${(state === 'done' ? 1 : state === 'next' ? 0 : progress.value) * 100}%` }));
  return (
    <View style={[styles.bar, { backgroundColor: 'rgba(255,255,255,0.34)' }]}>
      <Animated.View style={[{ height: 3, borderRadius: 2, backgroundColor: colors.onPhoto }, fill]} />
    </View>
  );
}

/** The memory's own photo; for a check-in, a real photo of that exact place if there is one. */
function Backdrop({ post }: { post: StoryItem }) {
  const own = storyPhoto(post);
  // Only with a known position: a name alone could bring back somewhere else's picture.
  const { name, lat, lng } = post.location ?? {};
  const place = usePlacePhoto(!own && name && lat != null && lng != null ? { name, lat, lng, country: null } : null, null);
  const source = own ?? place;
  if (!source) return <LinearGradient colors={[sand.brown, sand.espresso]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
  // My own photo is shown whole, never cropped; a place's photo fills the screen behind the words.
  return (
    <Image
      key={post.id}
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit={own ? 'contain' : 'cover'}
      transition={200}
      accessible
      accessibilityLabel={own ? post.caption || 'Photo' : `Photo of ${post.placeName}`}
      alt={own ? post.caption || 'Photo' : `Photo of ${post.placeName}`}
    />
  );
}

function Words({ post }: { post: StoryItem }) {
  const { colors, type } = useTheme();
  const big = post.kind !== 'photo';
  return (
    <>
      {post.placeName ? (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="location" size={big ? 22 : 16} color={colors.onPhoto} style={{ marginRight: 6 }} />
          <Text style={[big ? type.h1 : type.label, { color: colors.onPhoto, flex: 1 }]}>{post.placeName}</Text>
        </View>
      ) : null}
      {post.caption ? (
        <Text numberOfLines={10} style={[post.kind === 'note' ? type.h1 : type.body, { color: colors.onPhoto, marginTop: post.placeName ? 6 : 0 }]}>
          {post.kind === 'note' ? `“${post.caption}”` : post.caption}
        </Text>
      ) : null}
    </>
  );
}

/** Whether a screen reader is on. The web can't tell (it always says yes), so there the answer is no. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((v) => {
      if (live) setOn(v);
    });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}

const styles = StyleSheet.create({
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 180 },
  bottomScrim: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 360 },
  head: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  bar: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  words: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 20, paddingBottom: 16 },
  reply: { flex: 1, borderRadius: 28, borderWidth: 1, justifyContent: 'center', paddingHorizontal: 18 },
  input: { paddingVertical: 8, outlineStyle: 'none' } as object,
});
