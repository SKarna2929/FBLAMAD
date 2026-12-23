import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Avatar } from '@/components/Avatar';
import { Divider } from '@/components/ListRow';
import { PressableScale } from '@/components/PressableScale';
import { Sheet } from '@/components/Sheet';
import { DEFAULT_AVATAR } from '@/logic/avatar';
import { Activity, ActivityKind, timeAgo } from '@/logic/homeFeed';
import { useTheme } from '@/theme/theme';

const ICON: Record<ActivityKind, keyof typeof Ionicons.glyphMap> = {
  message: 'chatbubble',
  photo: 'image',
  checkin: 'location',
  note: 'create',
  expense: 'card',
  joined: 'person-add',
  loved: 'heart',
};

interface Props {
  visible: boolean;
  onClose: () => void;
  activity: Activity[];
  /** When the bell was last opened before now; anything later is marked new. */
  newSince: number;
  now: number;
  onOpen: (a: Activity) => void;
}

/** What the crew has been up to, across every trip. Each row opens the thing it's about. */
export function ActivitySheet({ visible, onClose, activity, newSince, now, onOpen }: Props) {
  const { colors, type } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title="Activity" subtitle={activity.length > 0 ? 'What your crew did in the last 30 days' : undefined}>
      {activity.length === 0 ? (
        <Text style={[type.body, { color: colors.subtle, paddingVertical: 16 }]}>Nothing yet. When your crew joins, chats, shares a photo or pays for something, you’ll see it here.</Text>
      ) : (
        activity.map((a, i) => {
          const fresh = a.at > newSince;
          return (
            <View key={a.id}>
              {i > 0 ? <Divider inset={56} /> : null}
              <PressableScale
                onPress={() => onOpen(a)}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${fresh ? 'New. ' : ''}${a.name} ${a.text}. ${a.tripName}, ${timeAgo(a.at, now)}`}
                style={styles.row}
              >
                <View>
                  <Avatar config={a.avatar ?? DEFAULT_AVATAR} size={44} framing="head" accessibilityLabel="" />
                  <View style={[styles.mark, { backgroundColor: a.kind === 'loved' ? colors.danger : colors.primary, borderColor: colors.surface }]}>
                    <Ionicons name={ICON[a.kind]} size={11} color={a.kind === 'loved' ? colors.surface : colors.onPrimary} />
                  </View>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text numberOfLines={3} style={[type.bodySm, { color: colors.text }]}>
                    <Text style={type.label}>{a.name}</Text> {a.text}
                  </Text>
                  <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>
                    {a.tripName} · {timeAgo(a.at, now)}
                  </Text>
                </View>
                {fresh ? (
                  <View style={[styles.fresh, { backgroundColor: colors.dangerSoft }]}>
                    <Text style={[type.micro, { color: colors.danger }]}>New</Text>
                  </View>
                ) : null}
              </PressableScale>
            </View>
          );
        })
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  mark: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  fresh: { marginLeft: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
});
