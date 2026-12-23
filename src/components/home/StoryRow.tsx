import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { Avatar } from '@/components/Avatar';
import { PressableScale } from '@/components/PressableScale';
import { firstName, StoryPerson } from '@/logic/homeFeed';
import type { StoryItem } from '@/models';
import { glow } from '@/theme/colors';
import { covers } from '@/theme/images';
import { useTheme } from '@/theme/theme';

const W = 76;
const H = 108;
const GAP = 3;
const RING = 2.5;

/** The picture in a memory, if it has one. */
export function storyPhoto(post: StoryItem) {
  return post.thumbBase64 ? { uri: `data:image/jpeg;base64,${post.thumbBase64}` } : post.coverKey ? covers[post.coverKey] : null;
}

interface Props {
  people: StoryPerson[];
  onInvite: () => void;
  onAdd: () => void;
  onOpen: (uid: string) => void;
  onChat: (person: StoryPerson) => void;
}

/**
 * The crew, as a row of tall capsules: what each person shared this week, new ones first and ringed.
 * Someone who hasn't shared anything shows as their avatar, and a tap opens the chat you're both in.
 */
export function StoryRow({ people, onInvite, onAdd, onOpen, onChat }: Props) {
  const { colors, spacing } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -spacing.screen }}
      contentContainerStyle={{ paddingHorizontal: spacing.screen, gap: 10 }}
    >
      <Capsule label="Invite" ring="dashed" onPress={onInvite} accessibilityLabel="Invite friends to your trip">
        <Ionicons name="person-add-outline" size={24} color={colors.text} />
      </Capsule>
      {people.map((p) => {
        const has = p.posts.length > 0;
        const name = p.me ? 'You' : firstName(p.name);
        const what = `${p.posts.length} ${p.posts.length === 1 ? 'memory' : 'memories'} this week`;
        return (
          <Capsule
            key={p.uid}
            label={p.me && !has ? 'Add yours' : name}
            strong={p.unseen}
            ring={p.unseen ? 'new' : has ? 'seen' : 'none'}
            onPress={() => (has ? onOpen(p.uid) : p.me ? onAdd() : onChat(p))}
            accessibilityLabel={
              has ? `${p.me ? 'Your story' : `${p.name}’s story`}, ${what}${p.unseen ? ', new' : ''}` : p.me ? 'Add a photo to your story' : `${p.name}. Nothing shared this week.`
            }
            accessibilityHint={!has && !p.me ? 'Opens your group chat' : undefined}
          >
            <Face person={p} />
          </Capsule>
        );
      })}
    </ScrollView>
  );
}

/** Their latest memory: the photo, or an icon and their avatar for a check-in or a note. */
function Face({ person }: { person: StoryPerson }) {
  const { colors } = useTheme();
  const post = person.posts[person.posts.length - 1];
  const photo = post ? storyPhoto(post) : null;
  if (photo) {
    return (
      <>
        <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
        <View style={[styles.corner, { borderColor: colors.surface }]}>
          <Avatar config={person.avatar} size={24} framing="head" accessibilityLabel="" />
        </View>
      </>
    );
  }
  return (
    <>
      <Avatar config={person.avatar} size={48} framing="head" accessibilityLabel="" />
      {post || person.me ? (
        <View style={[styles.mark, { backgroundColor: colors.primary, borderColor: colors.surfaceRaised }]}>
          <Ionicons name={!post ? 'add' : post.kind === 'checkin' ? 'location' : 'create'} size={13} color={colors.onPrimary} />
        </View>
      ) : null}
    </>
  );
}

interface CapsuleProps {
  label: string;
  ring: 'new' | 'seen' | 'none' | 'dashed';
  /** Bolder name, so "new" doesn't rest on the ring's colour. */
  strong?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  children: ReactNode;
}

function Capsule({ label, ring, strong, onPress, accessibilityLabel, accessibilityHint, children }: CapsuleProps) {
  const { colors, type, textScale, highContrast } = useTheme();
  const w = Math.round(W * textScale);
  const inset = GAP + RING;
  const edge = ring === 'dashed' || highContrast ? colors.outline : ring === 'seen' ? colors.border : 'transparent';
  return (
    <PressableScale onPress={onPress} scaleTo={0.94} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint} style={{ width: w }}>
      <View style={{ height: H, borderRadius: w / 2, overflow: 'hidden' }}>
        {ring === 'new' ? <LinearGradient colors={glow} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
        {ring === 'new' ? <View style={[styles.fill, { inset: RING, borderRadius: w / 2, backgroundColor: colors.bg }]} /> : null}
        {ring !== 'new' ? (
          <View style={[styles.fill, { inset: 0, borderRadius: w / 2, borderWidth: ring === 'seen' && !highContrast ? 2 : 1.5, borderStyle: ring === 'dashed' ? 'dashed' : 'solid', borderColor: edge }]} />
        ) : null}
        <View style={[styles.fill, styles.center, { inset, borderRadius: w / 2, overflow: 'hidden', backgroundColor: ring === 'dashed' ? 'transparent' : colors.surfaceRaised }]}>{children}</View>
      </View>
      <Text numberOfLines={1} style={[type.caption, { color: strong || ring === 'dashed' ? colors.text : colors.subtle, textAlign: 'center', marginTop: 6 }]}>
        {strong ? '● ' : ''}
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute' },
  center: { alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', bottom: 8, borderRadius: 14, borderWidth: 2 },
  mark: { position: 'absolute', bottom: 14, right: 10, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
