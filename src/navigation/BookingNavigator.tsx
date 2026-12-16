import { useEffect } from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenTips } from '@/components/tour/useScreenTips';
import { BookingTripContext } from '@/screens/booking/bookingShared';
import ExploreTab from '@/screens/booking/ExploreTab';
import FlightsTab from '@/screens/booking/FlightsTab';
import SavedTab from '@/screens/booking/SavedTab';
import StaysTab from '@/screens/booking/StaysTab';
import { useSavedStore } from '@/stores/savedStore';
import { useCalmMotion, useTheme } from '@/theme/theme';
import { BookingTabBar } from './BookingTabBar';
import type { BookingTabParamList, RootScreenProps } from './types';

const Tab = createBottomTabNavigator<BookingTabParamList>();

/**
 * One trip's booking section: Explore · Flights · Stays · Saved, with its own quiet bottom bar.
 * Opened from the trip page ("Getting there", "Where you'll stay") or the plan; back leaves it.
 */
export default function BookScreen({ route }: RootScreenProps<'Book'>) {
  useScreenTips('book');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const calm = useCalmMotion();
  const hydrate = useSavedStore((s) => s.hydrate);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <BookingTripContext.Provider value={route.params.tripId}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
        <Tab.Navigator
          initialRouteName={route.params.tab ?? 'Explore'}
          tabBar={(props) => <BookingTabBar {...props} />}
          // Back leaves the booking section instead of stepping through tabs.
          backBehavior="none"
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg }, animation: calm ? 'none' : 'fade' }}
        >
          <Tab.Screen name="Explore" component={ExploreTab} options={{ title: 'Explore' }} />
          <Tab.Screen name="Flights" component={FlightsTab} options={{ title: 'Flights' }} />
          <Tab.Screen name="Stays" component={StaysTab} options={{ title: 'Stays' }} />
          <Tab.Screen name="Saved" component={SavedTab} options={{ title: 'Saved' }} />
        </Tab.Navigator>
      </View>
    </BookingTripContext.Provider>
  );
}
