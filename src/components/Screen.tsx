import type { ReactNode } from 'react';
import { ScrollView, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Edge, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarInset } from '@/navigation/FloatingTabBar';
import { useTheme } from '@/theme/theme';
import { AmbientBackground } from './AmbientBackground';
import { TourScrollContext, useTourScroll } from './tour/scrollHost';
import { IconButton } from './IconButton';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  ambient?: 'top' | 'split' | 'center' | false;
  /** Pad the bottom so content clears the floating tab bar. */
  tabInset?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}

/** Standard page: safe areas, the 24 pt screen gutter, optional scrolling. */
export function Screen({
  children,
  scroll = true,
  ambient = 'split',
  tabInset = false,
  edges = ['top'],
  contentStyle,
}: ScreenProps) {
  const { colors, spacing } = useTheme();
  const tabPad = useTabBarInset();
  const insets = useSafeAreaInsets();
  const paddingBottom = tabInset ? tabPad : insets.bottom + spacing.xl;
  const { ref: tourScrollRef, onScroll: onTourScroll, scrollTo: tourScrollTo } = useTourScroll(tabInset ? tabPad : 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {ambient ? <AmbientBackground variant={ambient} /> : null}
      <SafeAreaView style={{ flex: 1 }} edges={edges}>
        {scroll ? (
          <ScrollView
            ref={tourScrollRef}
            onScroll={onTourScroll}
            scrollEventThrottle={32}
            contentContainerStyle={[{ paddingHorizontal: spacing.screen, paddingBottom }, contentStyle]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <TourScrollContext.Provider value={tourScrollTo}>{children}</TourScrollContext.Provider>
          </ScrollView>
        ) : (
          <View style={[{ flex: 1, paddingHorizontal: spacing.screen, paddingBottom }, contentStyle]}>{children}</View>
        )}
      </SafeAreaView>
    </View>
  );
}

interface HeaderProps {
  title: string;
  overline?: string;
  subtitle?: string;
  right?: ReactNode;
}

export function ScreenHeader({ title, overline, subtitle, right }: HeaderProps) {
  const { colors, type, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.lg, marginBottom: spacing.xl }}>
      <View style={{ flex: 1 }}>
        {overline ? (
          <Text style={[type.overline, { color: colors.subtle, marginBottom: 8 }]}>{overline}</Text>
        ) : null}
        <Text accessibilityRole="header" style={[type.display, { color: colors.text }]}>
          {title}
        </Text>
        {subtitle ? <Text style={[type.body, { color: colors.subtle, marginTop: 8 }]}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={{ marginLeft: 12 }}>{right}</View> : null}
    </View>
  );
}

/** Bottom action bar that respects the home indicator. */
export function CtaBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) }}>
      {children}
    </View>
  );
}

/** Header for modal screens: close button, centered title, balanced spacer. */
export function ModalHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8 }}>
      <IconButton icon="close" accessibilityLabel="Close without saving" onPress={onClose} size={48} />
      <Text accessibilityRole="header" style={[type.h2, { color: colors.text, flex: 1, textAlign: 'center' }]}>
        {title}
      </Text>
      <View style={{ width: 48 }} />
    </View>
  );
}

interface SectionProps {
  title: string;
  action?: { label: string; onPress: () => void };
}

export function SectionTitle({ title, action }: SectionProps) {
  const { colors, type, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.xxl, marginBottom: spacing.lg }}>
      <Text accessibilityRole="header" style={[type.h2, { color: colors.text, flex: 1 }]}>
        {title}
      </Text>
      {action ? (
        <Text
          accessibilityRole="button"
          onPress={action.onPress}
          style={[type.label, { color: colors.accentText, paddingVertical: 14, paddingLeft: 16, textDecorationLine: 'underline' }]}
        >
          {action.label}
        </Text>
      ) : null}
    </View>
  );
}
