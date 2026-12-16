import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { PressableScale } from '@/components/PressableScale';
import { useTheme } from '@/theme/theme';

const ICONS: Record<string, { on: keyof typeof Ionicons.glyphMap; off: keyof typeof Ionicons.glyphMap }> = {
  Explore: { on: 'compass', off: 'compass-outline' },
  Flights: { on: 'airplane', off: 'airplane-outline' },
  Stays: { on: 'bed', off: 'bed-outline' },
  Saved: { on: 'heart', off: 'heart-outline' },
};

/**
 * The booking section's bottom bar: plain, with a hairline on top and just an icon per tab, like the
 * app's own bar. The current tab is a filled icon in an espresso circle, so it never depends on
 * colour alone. Names stay spoken for screen readers, and show under the icons in Easy mode.
 */
export function BookingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors, type, touch, highContrast, easyMode } = useTheme();
  const insets = useSafeAreaInsets();
  const h = Math.max(56, touch + 8);
  const d = Math.max(48, touch);
  return (
    <TourTarget id="book.tabs">
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: colors.bg, borderColor: highContrast ? colors.outline : colors.border, paddingBottom: Math.max(insets.bottom, 8) }]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const label = typeof options.title === 'string' ? options.title : route.name;
        const fg = focused ? colors.onPrimary : colors.text;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        const tab = (
          <PressableScale
            key={route.key}
            onPress={onPress}
            feedback="select"
            scaleTo={0.96}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            aria-selected={focused}
            style={[styles.item, { minHeight: h }]}
          >
            <View style={[styles.circle, { width: d, height: d, borderRadius: d / 2, backgroundColor: focused ? colors.primary : 'transparent' }]}>
              <Ionicons name={focused ? ICONS[route.name].on : ICONS[route.name].off} size={22} color={fg} />
            </View>
            {easyMode ? (
              <Text
                style={[focused ? type.label : type.micro, { fontSize: 12, lineHeight: 16, color: colors.text, marginTop: 2 }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                importantForAccessibility="no"
                accessibilityElementsHidden
              >
                {label}
              </Text>
            ) : null}
          </PressableScale>
        );
        if (route.name === 'Stays')
          return (
            <TourTarget key={route.key} id="book.stays" style={{ flex: 1 }}>
              {tab}
            </TourTarget>
          );
        if (route.name === 'Saved')
          return (
            <TourTarget key={route.key} id="book.saved" style={{ flex: 1 }}>
              {tab}
            </TourTarget>
          );
        return tab;
      })}
    </View>
    </TourTarget>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  circle: { alignItems: 'center', justifyContent: 'center' },
});
