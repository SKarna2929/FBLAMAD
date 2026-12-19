import { useEffect, useState } from 'react';
import { Keyboard, LayoutChangeEvent, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/Avatar';
import { PressableScale } from '@/components/PressableScale';
import { TourTarget } from '@/components/tour/TourTarget';
import { DEFAULT_AVATAR } from '@/logic/avatar';
import { useProfileStore } from '@/stores/profileStore';
import { GLIDE, INSTANT } from '@/theme/motion';
import { spacing } from '@/theme/spacing';
import { Theme, useCalmMotion, useTheme } from '@/theme/theme';

/** Gap between the dock and the home indicator / screen edge. */
const FLOAT = spacing.lg;
/** The dock's padding around its row of tabs. */
const PAD = 6;
/** Tab names, shown only in Easy mode: one fixed, readable size so they always fit. */
const LABEL = { fontSize: 12, lineHeight: 16 };

/** One tab's size: a circle at the touch size, or taller with room for its name in Easy mode. */
function itemSize(theme: Pick<Theme, 'touch' | 'easyMode'>): { w: number; h: number } {
  const d = Math.max(52, theme.touch);
  return theme.easyMode ? { w: 72, h: d + 20 } : { w: d + 6, h: d };
}

/** Bottom padding a tab screen needs so content can scroll clear of the floating bar. */
export function useTabBarInset(): number {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  return itemSize(theme).h + PAD * 2 + Math.max(insets.bottom, FLOAT) + spacing.xl;
}

const ICONS: Record<string, { on: keyof typeof Ionicons.glyphMap; off: keyof typeof Ionicons.glyphMap }> = {
  Trips: { on: 'home', off: 'home-outline' },
  Plan: { on: 'calendar', off: 'calendar-outline' },
  Budget: { on: 'wallet', off: 'wallet-outline' },
  Feed: { on: 'chatbubble-ellipses', off: 'chatbubble-ellipses-outline' },
};

/**
 * A small floating white pill in the thumb zone: just icons, and Profile is your own avatar. The
 * current tab sits in an espresso circle that glides to the next one (it simply moves with calm
 * motion on). Each tab keeps its spoken name for screen readers; in Easy mode the names also show
 * under the icons, because a picture alone is harder for some people to read.
 */
export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const theme = useTheme();
  const { colors, type, isDark, easyMode, highContrast } = theme;
  const insets = useSafeAreaInsets();
  const avatar = useProfileStore((s) => s.profile?.avatar ?? DEFAULT_AVATAR);
  const keyboard = useKeyboardVisible();
  const [rowWidth, setRowWidth] = useState(0);
  const { w, h } = itemSize(theme);

  const slot = rowWidth > 0 ? rowWidth / state.routes.length : 0;
  const markW = easyMode ? slot - 4 : h;
  const markX = state.index * slot + (slot - markW) / 2;
  // `markX` and `glide` are plain data, so this is safe on the UI thread.
  const glide = useCalmMotion() ? INSTANT : GLIDE;
  const mark = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(markX, glide) }] }));

  if (keyboard) return null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, FLOAT) }]}>
      <TourTarget id="tabs.bar">
      <View
        style={[
          styles.bar,
          {
            padding: PAD,
            backgroundColor: colors.dock,
            borderColor: highContrast ? colors.outline : isDark ? 'rgba(255,255,255,0.12)' : 'rgba(38,34,30,0.06)',
            boxShadow: isDark ? undefined : '0 10px 28px rgba(60,45,30,0.16)',
          },
        ]}
      >
        <View accessibilityRole="tablist" style={styles.row} onLayout={(e: LayoutChangeEvent) => setRowWidth(e.nativeEvent.layout.width)}>
          {slot > 0 ? <Animated.View pointerEvents="none" style={[styles.mark, { width: markW, height: h, borderRadius: h / 2, backgroundColor: colors.primary }, mark]} /> : null}
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const { options } = descriptors[route.key];
            const label = typeof options.title === 'string' ? options.title : route.name;
            const isProfile = route.name === 'Profile';
            const fg = focused ? colors.onPrimary : colors.onDock;

            const onPress = () => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
            };

            const tab = (
              <PressableScale
                key={route.key}
                onPress={onPress}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                feedback="select"
                scaleTo={0.92}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: focused }}
                aria-selected={focused}
                style={[styles.item, { width: w, height: h }]}
              >
                {isProfile ? (
                  <Avatar config={avatar} size={easyMode ? 30 : 36} framing="head" ring={focused ? colors.onPrimary : colors.border} accessibilityLabel="" />
                ) : (
                  <Ionicons name={focused ? ICONS[route.name].on : ICONS[route.name].off} size={24} color={fg} />
                )}
                {easyMode ? (
                  <Text
                    style={[focused ? type.label : type.micro, LABEL, { color: fg, marginTop: 2 }]}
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
            return isProfile ? (
              <TourTarget key={route.key} id="tabs.profile">
                {tab}
              </TourTarget>
            ) : (
              tab
            );
          })}
        </View>
      </View>
      </TourTarget>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { borderRadius: 999, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  item: { alignItems: 'center', justifyContent: 'center' },
  mark: { position: 'absolute', left: 0, top: 0 },
});

/** The floating dock steps aside while typing, so it never covers a text field. */
function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}
