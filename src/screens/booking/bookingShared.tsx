import { createContext, ReactNode, useContext } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { IconButton } from '@/components/IconButton';
import { formatDay, formatTime } from '@/logic/dates';
import { isFlight } from '@/logic/schedule';
import type { ItineraryItem } from '@/models';
import type { BookingTabParamList, RootStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme/theme';

/** Navigation inside a booking tab: switch tabs, or open app screens (flight results, review). */
export type BookingNav = CompositeNavigationProp<BottomTabNavigationProp<BookingTabParamList>, NativeStackNavigationProp<RootStackParamList>>;
export const useBookingNav = () => useNavigation<BookingNav>();

/** Tell screen-reader users about a change they can't see happen (e.g. a heart filling in). */
export function announce(message: string): void {
  AccessibilityInfo.announceForAccessibility(message);
}

/** Which trip the booking section is for. Set once by the section, read by each tab. */
export const BookingTripContext = createContext<string>('');
export const useBookingTripId = () => useContext(BookingTripContext);

/**
 * Header shared by the four booking tabs: a back button that leaves the booking section (not just
 * the tab), the tab's title, and an optional button on the right.
 */
export function BookingHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  const { colors, type } = useTheme();
  const navigation = useNavigation();
  return (
    <View style={styles.header}>
      <IconButton icon="chevron-back" size={44} accessibilityLabel="Back to the trip" onPress={() => (navigation.getParent() ?? navigation).goBack()} />
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text accessibilityRole="header" style={[type.h2, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.caption, { color: colors.subtle }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? <View style={{ width: 44 }} />}
    </View>
  );
}

/** Flights and stays already on the trip's plan (not cancelled), in time order. */
export function bookedItems(items: ItineraryItem[]): { flights: ItineraryItem[]; stays: ItineraryItem[] } {
  const live = items.filter((i) => i.status !== 'cancelled');
  const order = (a: ItineraryItem, b: ItineraryItem) => `${a.day ?? ''} ${a.startTime ?? ''}`.localeCompare(`${b.day ?? ''} ${b.startTime ?? ''}`);
  return {
    flights: live.filter((i) => isFlight(i)).sort(order),
    stays: live.filter((i) => i.kind === 'lodging').sort(order),
  };
}

/** One flight or stay on the plan, as a quiet row: icon, name, when, and whether it's agreed. */
export function PlanRow({ item }: { item: ItineraryItem }) {
  const { colors, type, highContrast } = useTheme();
  const flight = isFlight(item);
  const when = item.day ? `${formatDay(item.day)}${item.startTime && flight ? ` · ${formatTime(item.startTime)}` : ''}${!flight && item.endDay ? ` – ${formatDay(item.endDay)}` : ''}` : 'No date yet';
  const agreed = item.status === 'confirmed';
  return (
    <View
      accessible
      accessibilityLabel={`${flight ? 'Flight' : 'Stay'}: ${item.title}. ${when}. ${agreed ? 'Confirmed' : 'Proposed'}.`}
      style={[styles.planRow, { borderColor: highContrast ? colors.outline : colors.border, borderWidth: highContrast ? 1.5 : 1 }]}
    >
      <Ionicons name={flight ? 'airplane-outline' : 'bed-outline'} size={20} color={colors.text} />
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <Text style={[type.label, { color: colors.text }]} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]}>{when}</Text>
      </View>
      <View style={[styles.status, { borderColor: highContrast ? colors.outline : colors.border }]}>
        <Ionicons name={agreed ? 'checkmark' : 'time-outline'} size={12} color={colors.text} style={{ marginRight: 4 }} />
        <Text style={[type.micro, { color: colors.text }]}>{agreed ? 'Confirmed' : 'Proposed'}</Text>
      </View>
    </View>
  );
}

/** Small section heading inside the booking tabs. */
export function BookingSection({ title, children }: { title: string; children: ReactNode }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ marginTop: 40 }}>
      <Text accessibilityRole="header" style={[type.overline, { color: colors.subtle, marginBottom: 12 }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** The honest footnote every booking tab carries. */
export function SampleNote() {
  const { colors, type } = useTheme();
  return (
    <View style={styles.note}>
      <Ionicons name="flask-outline" size={14} color={colors.subtle} style={{ marginRight: 8, marginTop: 2 }} />
      <Text style={[type.caption, { color: colors.subtle, flex: 1 }]}>Sample flights and stays, made up for this demo. Adding one to the plan shares the choice with the crew; nothing is booked or paid.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  planRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 16, marginBottom: 8 },
  status: { flexDirection: 'row', alignItems: 'center', minHeight: 24, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1 },
  note: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 40 },
});
