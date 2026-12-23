import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import FeedScreen from '@/screens/feed/FeedScreen';
import BudgetScreen from '@/screens/money/BudgetScreen';
import PlanScreen from '@/screens/plan/PlanScreen';
import ProfileScreen from '@/screens/profile/ProfileScreen';
import TripsScreen from '@/screens/trips/TripsScreen';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { FloatingTabBar } from './FloatingTabBar';
import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

/** Trips (lifecycle home) · Plan (Atlas AI + itinerary) · Budget · Feed (group chat) · Profile. */
export function TabNavigator() {
  const { colors } = useTheme();
  const calm = useCalmMotion();
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        animation: calm ? 'none' : 'shift',
      }}
    >
      <Tab.Screen name="Trips" component={TripsScreen} options={{ title: 'Trips' }} />
      <Tab.Screen name="Plan" component={PlanScreen} options={{ title: 'Plan' }} />
      <Tab.Screen name="Budget" component={BudgetScreen} options={{ title: 'Budget' }} />
      <Tab.Screen name="Feed" component={FeedScreen} options={{ title: 'Feed' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
}
