import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LoginScreen from '@/screens/auth/LoginScreen';
import OnboardingScreen from '@/screens/auth/OnboardingScreen';
import SignupScreen from '@/screens/auth/SignupScreen';
import WelcomeScreen from '@/screens/auth/WelcomeScreen';
import CreditsScreen from '@/screens/help/CreditsScreen';
import HelpScreen from '@/screens/help/HelpScreen';
import FlightResultsScreen from '@/screens/booking/FlightResultsScreen';
import FlightReviewScreen from '@/screens/booking/FlightReviewScreen';
import AddExpenseScreen from '@/screens/money/AddExpenseScreen';
import BudgetCapScreen from '@/screens/money/BudgetCapScreen';
import ExpenseDetailScreen from '@/screens/money/ExpenseDetailScreen';
import ScanReceiptScreen from '@/screens/money/ScanReceiptScreen';
import ChecklistScreen from '@/screens/feed/ChecklistScreen';
import SettleUpScreen from '@/screens/money/SettleUpScreen';
import AddCardScreen from '@/screens/plan/AddCardScreen';
import ImportBookingScreen from '@/screens/plan/ImportBookingScreen';
import CopilotScreen from '@/screens/plan/CopilotScreen';
import GroupDeckScreen from '@/screens/plan/GroupDeckScreen';
import DecisionScreen from '@/screens/plan/DecisionScreen';
import DeckScreen from '@/screens/plan/DeckScreen';
import ItemDetailScreen from '@/screens/plan/ItemDetailScreen';
import ItemEditorScreen from '@/screens/plan/ItemEditorScreen';
import EditAvatarScreen from '@/screens/profile/EditAvatarScreen';
import EditVibesScreen from '@/screens/profile/EditVibesScreen';
import NeedsScreen from '@/screens/profile/NeedsScreen';
import PreferencesScreen from '@/screens/profile/PreferencesScreen';
import { PrivacyPolicyScreen, TermsScreen } from '@/screens/legal/LegalScreens';
import BlockedPeopleScreen from '@/screens/profile/BlockedPeopleScreen';
import AddMemoryScreen from '@/screens/remember/AddMemoryScreen';
import RecapScreen from '@/screens/remember/RecapScreen';
import StoryBoardScreen from '@/screens/remember/StoryBoardScreen';
import CreateTripScreen from '@/screens/trips/CreateTripScreen';
import JoinTripScreen from '@/screens/trips/JoinTripScreen';
import TripOverviewScreen from '@/screens/trips/TripOverviewScreen';
import TripSettingsScreen from '@/screens/trips/TripSettingsScreen';
import { useAuthStore } from '@/stores/authStore';
import { useCalmMotion, useTheme } from '@/theme/theme';
import BookScreen from './BookingNavigator';
import { TabNavigator } from './TabNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Auth-aware root. Swapping screen groups (rather than navigating) means signed-out
 * users can never "back" into the app and signed-in users never see the auth screens.
 *
 * Each group opens on its first screen, so signed-out people always start at the intro. Don't use
 * initialRouteName: the navigator reads it only once, at launch, not again after signing in or out.
 */
export function RootNavigator() {
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const deferEntry = useAuthStore((s) => s.deferEntry);
  const signedIn = !!user && !deferEntry;
  // With Reduce motion (the phone's, the app's, or Easy mode) screens fade instead of sliding.
  const calm = useCalmMotion();
  const modal = { presentation: 'modal' as const, animation: calm ? ('fade' as const) : ('slide_from_bottom' as const) };

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: calm ? 'fade' : 'slide_from_right',
      }}
    >
      {signedIn ? (
        <>
          <Stack.Screen name="Tabs" component={TabNavigator} options={{ animation: 'fade' }} />
          <Stack.Screen name="Help" component={HelpScreen} />
          <Stack.Screen name="Credits" component={CreditsScreen} />
          <Stack.Screen name="BlockedPeople" component={BlockedPeopleScreen} />
          <Stack.Screen name="Preferences" component={PreferencesScreen} />
          <Stack.Screen name="Needs" component={NeedsScreen} />
          <Stack.Screen name="EditAvatar" component={EditAvatarScreen} options={{ ...modal, gestureEnabled: false }} />
          <Stack.Screen name="EditVibes" component={EditVibesScreen} options={modal} />
          <Stack.Screen name="CreateTrip" component={CreateTripScreen} options={modal} />
          <Stack.Screen name="JoinTrip" component={JoinTripScreen} options={modal} />
          <Stack.Screen name="TripOverview" component={TripOverviewScreen} />
          <Stack.Screen name="TripSettings" component={TripSettingsScreen} />
          <Stack.Screen name="Deck" component={DeckScreen} options={{ animation: calm ? 'fade' : 'slide_from_bottom' }} />
          <Stack.Screen name="AddCard" component={AddCardScreen} options={modal} />
          <Stack.Screen name="ImportBooking" component={ImportBookingScreen} options={modal} />
          <Stack.Screen name="ItemEditor" component={ItemEditorScreen} options={modal} />
          <Stack.Screen name="ItemDetail" component={ItemDetailScreen} />
          <Stack.Screen name="Decision" component={DecisionScreen} options={modal} />
          <Stack.Screen name="AddExpense" component={AddExpenseScreen} options={modal} />
          <Stack.Screen name="ExpenseDetail" component={ExpenseDetailScreen} />
          <Stack.Screen name="ScanReceipt" component={ScanReceiptScreen} options={modal} />
          <Stack.Screen name="BudgetCap" component={BudgetCapScreen} options={modal} />
          <Stack.Screen name="StoryBoard" component={StoryBoardScreen} />
          <Stack.Screen name="AddMemory" component={AddMemoryScreen} options={modal} />
          <Stack.Screen name="Recap" component={RecapScreen} />
          <Stack.Screen name="Copilot" component={CopilotScreen} options={{ ...modal, gestureEnabled: false }} />
          <Stack.Screen name="GroupDeck" component={GroupDeckScreen} />
          <Stack.Screen name="SettleUp" component={SettleUpScreen} />
          <Stack.Screen name="Checklist" component={ChecklistScreen} />
          <Stack.Screen name="Book" component={BookScreen} />
          <Stack.Screen name="FlightResults" component={FlightResultsScreen} />
          <Stack.Screen name="FlightReview" component={FlightReviewScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ animation: 'fade' }} />
          <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ animation: 'fade' }} />
          <Stack.Screen name="Signup" component={SignupScreen} options={{ gestureEnabled: false }} />
          <Stack.Screen name="Login" component={LoginScreen} />
        </>
      )}
      {/* Readable before signing up and from Profile. */}
      <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} navigationKey={signedIn ? 'in' : 'out'} />
      <Stack.Screen name="Terms" component={TermsScreen} navigationKey={signedIn ? 'in' : 'out'} />
    </Stack.Navigator>
  );
}
