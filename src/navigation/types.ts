import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { StoryItem } from '@/models';
import type { FlightLeg } from '@/models/booking';

export type TabParamList = {
  Trips: undefined;
  /** `day` opens the schedule on that day; `at` makes each request count, even for the same day. */
  Plan: { day: string; at: number } | undefined;
  Budget: undefined;
  Feed: undefined;
  Profile: undefined;
};

/** The booking section's own tabs (opened from a trip). */
export type BookingTabParamList = {
  Explore: undefined;
  Flights: undefined;
  Stays: undefined;
  Saved: undefined;
};

export type RootStackParamList = {
  Onboarding: undefined;
  Welcome: undefined;
  Signup: undefined;
  Login: undefined;
  PrivacyPolicy: undefined;
  Terms: undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Help: undefined;
  EditAvatar: undefined;
  EditVibes: undefined;
  Needs: undefined;
  Preferences: undefined;
  Credits: undefined;
  BlockedPeople: undefined;
  /** `place` starts the search with a place typed on Home. */
  CreateTrip: { place?: string } | undefined;
  JoinTrip: { code?: string } | undefined;
  TripOverview: { tripId: string };
  TripSettings: { tripId: string };
  Deck: { tripId: string };
  AddCard: { tripId: string; mode?: 'card' | 'link'; url?: string };
  ImportBooking: { tripId: string };
  ItemEditor: { tripId: string; itemId?: string; day?: string };
  ItemDetail: { tripId: string; itemId: string };
  Decision: { tripId: string; subjectType: 'deck' | 'item'; refId: string; decisionId?: string };
  AddExpense: { tripId: string; expenseId?: string };
  ExpenseDetail: { tripId: string; expenseId: string };
  ScanReceipt: { tripId: string };
  BudgetCap: { tripId: string };
  StoryBoard: { tripId: string };
  AddMemory: { tripId: string; kind: StoryItem['kind'] };
  Recap: { tripId: string };
  Copilot: { tripId: string; mode: 'voice' | 'quiz' | 'review' };
  GroupDeck: { tripId: string };
  SettleUp: { tripId: string };
  Checklist: { tripId: string };
  Book: { tripId: string; tab?: keyof BookingTabParamList };
  FlightResults: { tripId: string; leg: FlightLeg };
  FlightReview: { tripId: string };
};

export type RootScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, T>;

declare global {
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
