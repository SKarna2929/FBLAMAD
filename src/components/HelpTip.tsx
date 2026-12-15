import { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';
import { IconButton } from './IconButton';
import { PrimaryButton } from './PrimaryButton';
import { Sheet } from './Sheet';

/** "?" button on complex screens that opens a three-line explainer. */
export function HelpTip({ title, lines }: { title: string; lines: string[] }) {
  const { colors, type } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton icon="help" accessibilityLabel={`How ${title} works`} onPress={() => setOpen(true)} size={44} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={title} footer={<PrimaryButton label="Got it" onPress={() => setOpen(false)} />}>
        {lines.map((l, i) => (
          <View key={i} style={{ flexDirection: 'row', marginBottom: 16 }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Text style={[type.label, { color: colors.text }]}>{i + 1}</Text>
            </View>
            <Text style={[type.body, { color: colors.text, flex: 1 }]}>{l}</Text>
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
          <Ionicons name="book-outline" size={16} color={colors.subtle} style={{ marginRight: 8 }} />
          <Text style={[type.caption, { color: colors.subtle }]}>More in Profile → Help & features</Text>
        </View>
      </Sheet>
    </>
  );
}
