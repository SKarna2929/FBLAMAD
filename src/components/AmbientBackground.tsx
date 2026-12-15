import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme';

interface Props {
  /** Kept for call sites; the canvas is plain in every variant. */
  variant?: 'top' | 'split' | 'center';
}

/** The canvas: plain white (charcoal in dark mode). Colour comes from the photography, not the page. */
export function AmbientBackground(_props: Props) {
  const { colors } = useTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden />;
}
