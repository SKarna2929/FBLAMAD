import { ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { Member } from '@/models';
import { useTheme } from '@/theme/theme';
import { Avatar } from './Avatar';
import { PressableScale } from './PressableScale';

/** Pick one or several travelers by avatar. Selection = ring + check badge + state (not color alone). */
export function MemberPicker({
  members,
  selected,
  onToggle,
  meUid,
  label,
  single = false,
}: {
  members: Member[];
  selected: string[];
  onToggle: (uid: string) => void;
  meUid: string;
  label: string;
  /** Exactly one can be chosen (e.g. who paid): reads as radio buttons, not checkboxes. */
  single?: boolean;
}) {
  const { colors, type } = useTheme();
  return (
    <View accessibilityRole={single ? 'radiogroup' : undefined} accessibilityLabel={label}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24 }} contentContainerStyle={{ paddingHorizontal: 24, gap: 16 }}>
        {members.map((m) => {
          const on = selected.includes(m.uid);
          const name = m.uid === meUid ? 'You' : m.displayName;
          return (
            <PressableScale
              key={m.uid}
              onPress={() => onToggle(m.uid)}
              feedback="select"
              accessibilityRole={single ? 'radio' : 'checkbox'}
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${name}, ${label}`}
              style={{ alignItems: 'center', width: 72, minHeight: 88 }}
            >
              <View>
                <Avatar config={m.avatar} size={52} framing="head" ring={on ? (colors.accent) : colors.border} accessibilityLabel="" />
                {on ? (
                  <View style={{ position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg }}>
                    <Ionicons name="checkmark" size={13} color={colors.onPrimary} />
                  </View>
                ) : null}
              </View>
              <Text style={[type.caption, { color: on ? colors.text : colors.subtle, marginTop: 8 }]} numberOfLines={1}>
                {name}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}
