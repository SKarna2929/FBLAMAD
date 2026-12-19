import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { MemberPicker } from '@/components/MemberPicker';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProgressRing } from '@/components/ProgressRing';
import { Screen, SectionTitle } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { TopBar } from '@/components/TopBar';
import { progress, sortChecklist } from '@/logic/checklist';
import type { ChecklistItem } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { confirmAction } from '@/services/dialog';
import { addChecklistItem, assignChecklist, deleteChecklistItem, toggleChecklist } from '@/services/feedService';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { nameOf, TripData, useTripData } from '@/viewmodels/useTripData';

type Filter = 'all' | 'mine' | 'open';

/** Shared packing list and to-dos, Reminders-style: two lists, round checkboxes, assignee avatars. */
export default function ChecklistScreen({ route }: RootScreenProps<'Checklist'>) {
  useScreenTips('checklist');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const [filter, setFilter] = useState<Filter>('all');
  const [assigning, setAssigning] = useState<ChecklistItem | null>(null);
  if (!data) return null;
  const p = progress(data.checklist);
  const pick = (i: ChecklistItem) => (filter === 'mine' ? i.assigneeUid === data.uid : filter === 'open' ? !i.assigneeUid && !i.done : true);
  const packing = sortChecklist(data.checklist.filter((i) => i.category === 'packing' && pick(i)));
  const todos = sortChecklist(data.checklist.filter((i) => i.category === 'todo' && pick(i)));

  return (
    <Screen>
      <TopBar title="Checklist" subtitle={data.trip.name} />
      <TourTarget id="checklist.items">
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <ProgressRing ratio={p.ratio} label={`${Math.round(p.ratio * 100)}%`} sublabel="ready" size={76} />
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Text style={[type.h2, { color: colors.text }]}>
              {p.done} of {p.total} done
            </Text>
            <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>
              {data.checklist.filter((i) => i.assigneeUid === data.uid && !i.done).length} on you · {data.checklist.filter((i) => !i.assigneeUid && !i.done).length} unclaimed
            </Text>
          </View>
        </View>
      </Card>
      </TourTarget>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
        {(
          [
            ['all', 'All'],
            ['mine', 'Mine'],
            ['open', 'Unclaimed'],
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <Chip key={id} label={label} size="sm" selected={filter === id} onPress={() => setFilter(id)} />
        ))}
      </View>
      <List title="Packing" icon="bag-handle" items={packing} category="packing" data={data} onAssign={setAssigning} />
      <List title="To-dos" icon="list" items={todos} category="todo" data={data} onAssign={setAssigning} />

      <Sheet visible={!!assigning} onClose={() => setAssigning(null)} title="Who’s on it?" subtitle={assigning?.text}>
        {assigning ? (
          <>
            <MemberPicker
              members={data.members}
              selected={assigning.assigneeUid ? [assigning.assigneeUid] : []}
              meUid={data.uid}
              label="Assign to"
              single
              onToggle={(u) => {
                assignChecklist(data.trip.id, assigning, assigning.assigneeUid === u ? null : u);
                haptic.success();
                setAssigning(null);
              }}
            />
            <PrimaryButton
              label="Leave unclaimed"
              variant="ghost"
              size="md"
              style={{ marginTop: 12 }}
              onPress={() => {
                assignChecklist(data.trip.id, assigning, null);
                setAssigning(null);
              }}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function List({
  title,
  icon,
  items,
  category,
  data,
  onAssign,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  items: ChecklistItem[];
  category: ChecklistItem['category'];
  data: TripData;
  onAssign: (i: ChecklistItem) => void;
}) {
  const { colors, type } = useTheme();
  const [text, setText] = useState('');
  const add = () => {
    try {
      addChecklistItem(data.trip, text, category, null);
      setText('');
      haptic.tap();
    } catch (e) {
      toast(errorMessage(e), { tone: 'error' });
    }
  };
  return (
    <>
      <SectionTitle title={`${title} · ${items.filter((i) => !i.done).length} left`} />
      <Card padded={false}>
        {items.map((i, idx) => {
          const assignee = i.assigneeUid ? data.memberByUid.get(i.assigneeUid) : undefined;
          return (
            <View key={i.id} style={[styles.row, { borderTopWidth: idx ? StyleSheet.hairlineWidth : 0, borderColor: colors.border }]}>
              <Pressable
                onPress={() => {
                  toggleChecklist(data.trip.id, i);
                  haptic.select();
                }}
                onLongPress={async () => {
                  if (await confirmAction('Delete item?', i.text, 'Delete')) deleteChecklistItem(data.trip.id, i);
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: i.done }}
                aria-checked={i.done}
                accessibilityLabel={`${i.text}${assignee ? `, assigned to ${nameOf(data, assignee.uid)}` : ', unclaimed'}`}
                accessibilityHint="Long press to delete"
                style={styles.check}
              >
                <View style={[styles.circle, { borderColor: i.done ? colors.success : colors.outline, backgroundColor: i.done ? colors.success : 'transparent' }]}>
                  {i.done ? <Ionicons name="checkmark" size={15} color="#fff" /> : null}
                </View>
                <Text style={[type.body, { flex: 1, color: i.done ? colors.subtle : colors.text, textDecorationLine: i.done ? 'line-through' : 'none' }]}>{i.text}</Text>
              </Pressable>
              <Pressable onPress={() => onAssign(i)} accessibilityRole="button" accessibilityLabel={assignee ? `Assigned to ${nameOf(data, assignee.uid)}. Change.` : 'Assign someone'} hitSlop={8} style={{ padding: 8 }}>
                {assignee ? (
                  <Avatar config={assignee.avatar} size={30} framing="head" accessibilityLabel="" />
                ) : (
                  <View style={[styles.empty, { borderColor: colors.outline }]}>
                    <Ionicons name="person-add-outline" size={13} color={colors.subtle} />
                  </View>
                )}
              </Pressable>
            </View>
          );
        })}
        <View style={[styles.row, { borderTopWidth: items.length ? StyleSheet.hairlineWidth : 0, borderColor: colors.border }]}>
          <Ionicons name={icon} size={20} color={colors.accentText} style={{ marginHorizontal: 4 }} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={category === 'packing' ? 'Add something to pack' : 'Add a to-do'}
            placeholderTextColor={colors.subtle}
            maxLength={60}
            onSubmitEditing={add}
            returnKeyType="done"
            accessibilityLabel={`New ${title.toLowerCase()} item`}
            style={[type.body, { flex: 1, color: colors.text, minHeight: 48, marginLeft: 8, outlineStyle: 'none' } as object]}
          />
          <IconButton icon="add" accessibilityLabel={`Add ${title.toLowerCase()} item`} onPress={add} variant="accent" size={36} disabled={!text.trim()} />
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 56 },
  check: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  circle: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  empty: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
});
