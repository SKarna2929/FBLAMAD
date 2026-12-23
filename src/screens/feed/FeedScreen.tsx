import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { AmbientBackground } from '@/components/AmbientBackground';
import { Avatar } from '@/components/Avatar';
import { type ContentAction, ContentActionsSheet } from '@/components/ContentActionsSheet';
import { IconButton } from '@/components/IconButton';
import { PressableScale } from '@/components/PressableScale';
import { ProgressRing } from '@/components/ProgressRing';
import { NoTripState, TabTitle } from '@/components/TripSwitcher';
import { useNow } from '@/data/hooks';
import { progress } from '@/logic/checklist';
import { addDays, clockOf, formatDay, formatTime, isoFromEpoch, weekday } from '@/logic/dates';
import type { Message } from '@/models';
import { useTabBarInset } from '@/navigation/FloatingTabBar';
import type { RootStackParamList } from '@/navigation/types';
import { deleteMessage, pinMessage, postMessage } from '@/services/feedService';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { MAX_MESSAGE } from '@/services/validator';
import { toast } from '@/stores/toastStore';
import { DURATION, riseIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { nameOf, TripData, useTripData } from '@/viewmodels/useTripData';
import { useCurrentTrip } from '@/viewmodels/useTrips';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Feed — the trip's group chat: one pinned announcement on top, bubbles grouped by day, and a
 * composer at the bottom. The shared checklist lives one tap away (top right).
 */
export default function FeedScreen() {
  useScreenTips('feed');
  const { colors, type } = useTheme();
  const navigation = useNavigation<Nav>();
  const current = useCurrentTrip();
  const data = useTripData(current?.trip.id ?? null);
  const p = data ? progress(data.checklist) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="split" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={{ paddingHorizontal: 24 }}>
          <TabTitle
            title="Feed"
            current={current}
            right={
              data && p ? (
                <TourTarget id="feed.checklist">
                <PressableScale
                  onPress={() => navigation.navigate('Checklist', { tripId: data.trip.id })}
                  scaleTo={0.94}
                  accessibilityRole="button"
                  accessibilityLabel={`Checklist: ${p.done} of ${p.total} done. Open checklist.`}
                  style={{ alignItems: 'center' }}
                >
                  <ProgressRing ratio={p.ratio} label={`${p.done}/${p.total}`} size={50} />
                  <Text style={[type.micro, { color: colors.subtle, marginTop: 4 }]}>Checklist</Text>
                </PressableScale>
                </TourTarget>
              ) : undefined
            }
          />
        </View>
        {!current || !data ? (
          <View style={{ paddingHorizontal: 24 }}>
            <NoTripState what="your trip’s group chat" />
          </View>
        ) : (
          <Chat data={data} />
        )}
      </SafeAreaView>
    </View>
  );
}

function dayLabel(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return `${weekday(day)}, ${formatDay(day)}`;
}

function Chat({ data }: { data: TripData }) {
  const { colors, type, radii, isDark, highContrast, shadows } = useTheme();
  const tabInset = useTabBarInset();
  const scroll = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState('');
  const [pin, setPin] = useState(false);
  const [selected, setSelected] = useState<Message | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const pinned = data.trip.pinnedMessageId ? data.messages.find((m) => m.id === data.trip.pinnedMessageId) : undefined;
  const today = isoFromEpoch(useNow(60_000));

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const send = () => {
    try {
      postMessage(data.trip, text, pin);
      setText('');
      setPin(false);
      haptic.tap();
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
      haptic.warn();
    }
  };

  const actionsFor = (m: Message): ContentAction[] => {
    const out: ContentAction[] = [];
    if (data.isOrganizer) {
      out.push(
        m.id === pinned?.id
          ? { icon: 'pin-outline', label: 'Unpin announcement', onPress: () => pinMessage(data.trip, null) }
          : { icon: 'pin-outline', label: 'Pin as announcement', onPress: () => pinMessage(data.trip, m.id) },
      );
    }
    if (m.authorUid === data.uid || data.isOrganizer) {
      out.push({ icon: 'trash-outline', label: 'Delete message', danger: true, confirm: 'It disappears for everyone.', onPress: () => deleteMessage(data.trip, m) });
    }
    return out;
  };

  // Group consecutive messages by day.
  const rows: ({ kind: 'day'; day: string } | { kind: 'msg'; m: Message; first: boolean; last: boolean })[] = [];
  let lastDay = '';
  data.messages.forEach((m, i) => {
    const d = isoFromEpoch(m.createdAt);
    if (d !== lastDay) {
      rows.push({ kind: 'day', day: d });
      lastDay = d;
    }
    const prev = data.messages[i - 1];
    const next = data.messages[i + 1];
    const sameAsPrev = prev && prev.authorUid === m.authorUid && isoFromEpoch(prev.createdAt) === d;
    const sameAsNext = next && next.authorUid === m.authorUid && isoFromEpoch(next.createdAt) === d;
    rows.push({ kind: 'msg', m, first: !sameAsPrev, last: !sameAsNext });
  });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      {pinned ? (
        <TourTarget id="feed.pinned">
        <View accessible accessibilityLabel={`Pinned announcement from ${nameOf(data, pinned.authorUid)}: ${pinned.text}`} style={[styles.pinned, { backgroundColor: colors.surface, borderColor: highContrast ? colors.outline : 'transparent', boxShadow: isDark ? undefined : shadows.soft }]}>
          <Ionicons name="pin" size={16} color={colors.accentText} style={{ marginRight: 12, marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={[type.overline, { color: colors.subtle }]}>Pinned · {nameOf(data, pinned.authorUid)}</Text>
            <Text style={[type.label, { color: colors.text, marginTop: 2 }]}>{pinned.text}</Text>
          </View>
          {data.isOrganizer ? <IconButton icon="close" accessibilityLabel="Unpin announcement" onPress={() => pinMessage(data.trip, null)} size={32} /> : null}
        </View>
        </TourTarget>
      ) : null}

      <TourTarget id="feed.messages" style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled"
        accessibilityLabel="Messages"
      >
        {rows.length === 0 ? (
          <View style={{ alignItems: 'center', marginTop: 40 }}>
            <Text style={{ fontSize: 40 }}>💬</Text>
            <Text style={[type.h3, { color: colors.text, marginTop: 8 }]}>Start the conversation</Text>
            <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4, textAlign: 'center' }]}>Share flight times, ask who’s bringing the charger, or just say hi.</Text>
          </View>
        ) : null}
        {rows.map((r) =>
          r.kind === 'day' ? (
            <Text key={`d${r.day}`} style={[type.caption, { color: colors.subtle, textAlign: 'center', marginVertical: 12 }]}>
              {dayLabel(r.day, today)}
            </Text>
          ) : (
            <Bubble key={r.m.id} m={r.m} data={data} first={r.first} last={r.last} onLong={() => { haptic.select(); setSelected(r.m); }} />
          ),
        )}
      </ScrollView>
      </TourTarget>

      <TourTarget id="feed.composer">
      <View style={[styles.composer, { marginBottom: keyboard ? 8 : tabInset - 16 }]}>
        {data.isOrganizer ? (
          <IconButton icon={pin ? 'pin' : 'pin-outline'} accessibilityLabel={pin ? 'Will pin as the announcement. Tap to cancel.' : 'Pin as announcement'} onPress={() => setPin((x) => !x)} size={48} variant={pin ? 'accent' : 'surface'} />
        ) : null}
        <View style={[styles.input, { backgroundColor: colors.surface, borderColor: pin ? colors.accent : colors.border, borderRadius: radii.xl }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={pin ? 'Announcement for everyone…' : 'Message the crew'}
            placeholderTextColor={colors.subtle}
            multiline
            maxLength={MAX_MESSAGE}
            accessibilityLabel="Message"
            style={[type.body, { color: colors.text, maxHeight: 110, paddingVertical: 12, outlineStyle: 'none' } as object]}
          />
        </View>
        <IconButton icon="arrow-up" accessibilityLabel="Send message" onPress={send} variant="accent" size={48} disabled={!text.trim()} />
      </View>
      </TourTarget>
      {selected ? (
        <ContentActionsSheet
          target={{ tripId: data.trip.id, coll: 'messages', id: selected.id, authorUid: selected.authorUid }}
          noun="message"
          authorName={nameOf(data, selected.authorUid)}
          mine={selected.authorUid === data.uid}
          actions={actionsFor(selected)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

function Bubble({ m, data, first, last, onLong }: { m: Message; data: TripData; first: boolean; last: boolean; onLong: () => void }) {
  const { colors, type } = useTheme();
  const mine = m.authorUid === data.uid;
  const author = data.memberByUid.get(m.authorUid);
  return (
    <Animated.View entering={riseIn(0, 8, DURATION.base)} style={{ flexDirection: mine ? 'row-reverse' : 'row', alignItems: 'flex-end', marginTop: first ? 10 : 2 }}>
      {!mine ? <View style={{ width: 32 }}>{last && author ? <Avatar config={author.avatar} size={30} framing="head" accessibilityLabel="" /> : null}</View> : null}
      <Pressable
        onLongPress={onLong}
        accessibilityRole="text"
        accessibilityLabel={`${nameOf(data, m.authorUid)}, ${formatTime(clockOf(m.createdAt))}: ${m.text}`}
        accessibilityHint={mine ? 'Long press for options' : 'Long press to report, block and more'}
        accessibilityActions={[{ name: 'longpress', label: 'Message options' }]}
        onAccessibilityAction={onLong}
        style={{ maxWidth: '78%', marginHorizontal: 8 }}
      >
        {first && !mine ? <Text style={[type.caption, { color: colors.subtle, marginBottom: 4, marginLeft: 4 }]}>{nameOf(data, m.authorUid)}</Text> : null}
        <View
          style={[
            styles.bubble,
            mine ? { backgroundColor: colors.primary, borderBottomRightRadius: last ? 6 : 20 } : { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, borderBottomLeftRadius: last ? 6 : 20 },
          ]}
        >
          <Text style={[type.body, { color: mine ? colors.onPrimary : colors.text }]}>{m.text}</Text>
        </View>
        {last ? <Text style={[type.micro, { color: colors.subtle, marginTop: 4, textAlign: mine ? 'right' : 'left', marginHorizontal: 4 }]}>{formatTime(clockOf(m.createdAt))}</Text> : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pinned: { flexDirection: 'row', alignItems: 'flex-start', marginHorizontal: 24, marginBottom: 8, padding: 16, borderRadius: 24, borderWidth: 1.5 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 24, paddingTop: 8 },
  input: { flex: 1, borderWidth: 1.5, paddingHorizontal: 16, minHeight: 48, justifyContent: 'center' },
  bubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20 },
});
