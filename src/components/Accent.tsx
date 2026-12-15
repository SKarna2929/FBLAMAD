import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { useTheme } from '@/theme/theme';
import { accentItalic } from '@/theme/typography';

/**
 * An accent word inside a serif title — italic and brown ("Where to <Accent>next?</Accent>").
 * Nest it in the title's Text so it takes the title's size.
 */
export function Accent({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[accentItalic(), { color: colors.accentText }]}>{children}</Text>;
}
