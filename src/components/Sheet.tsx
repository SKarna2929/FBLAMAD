import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';

import { sheetIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { IconButton } from './IconButton';
import { useTourBlock } from './tour/useTourBlock';

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned under the scrolling content (e.g. a confirm button). */
  footer?: ReactNode;
}

/**
 * Bottom sheet (RN Modal — works in Expo Go). The backdrop fades while the sheet glides up on the iOS
 * sheet curve. Backdrop tap, close button and Android back all dismiss.
 */
export function Sheet({ visible, onClose, title, subtitle, children, footer }: Props) {
  const { colors, type, radii } = useTheme();
  useTourBlock(visible);
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <Animated.View
          entering={sheetIn()}
          accessibilityViewIsModal
          accessibilityLabel={title}
          aria-label={title}
          role="dialog"
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: radii.xxl,
              borderTopRightRadius: radii.xxl,
              paddingBottom: Math.max(insets.bottom, 16),
              borderColor: colors.border,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={[type.h2, { color: colors.text }]}>
                {title}
              </Text>
              {subtitle ? <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>{subtitle}</Text> : null}
            </View>
            <IconButton icon="close" accessibilityLabel={`Close ${title}`} onPress={onClose} size={44} />
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 24, paddingTop: 12 }}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { maxHeight: '88%', borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginTop: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 24, paddingTop: 16, paddingBottom: 12 },
});
