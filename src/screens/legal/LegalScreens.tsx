import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';

import { Card } from '@/components/Card';
import { GlowOrb } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { type LegalDoc, PRIVACY, TERMS } from '@/content/legal';
import { riseIn, settleIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

/**
 * Privacy Policy and Terms, readable signed in or out: a glowing emblem and three quick points
 * glide in first, then each section as its own card. The words live in content/legal.ts.
 */
function Legal({ doc, icon }: { doc: LegalDoc; icon: 'shield-checkmark-outline' | 'reader-outline' }) {
  const { colors, type } = useTheme();
  return (
    <Screen>
      <TopBar title="" />
      <Animated.View entering={settleIn()} style={{ alignItems: 'center' }}>
        <GlowOrb icon={icon} />
      </Animated.View>
      <Rise order={1}>
        <Text accessibilityRole="header" style={[type.display, { color: colors.text, textAlign: 'center', marginTop: 16 }]}>
          {doc.title}
        </Text>
        <Text style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 4 }]}>Updated {doc.updated}</Text>
        <Text style={[type.body, { color: colors.subtle, textAlign: 'center', marginTop: 16 }]}>{doc.intro}</Text>
      </Rise>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 24, marginBottom: 8 }}>
        {doc.glance.map((g, i) => (
          <Animated.View key={g.text} entering={riseIn(200 + i * 80, 16)} style={{ flex: 1 }}>
            <View accessible accessibilityLabel={g.text} style={{ flex: 1, alignItems: 'center', padding: 12, borderRadius: 20, backgroundColor: colors.accentSoft }}>
              <Ionicons name={g.icon} size={24} color={colors.accentText} />
              <Text style={[type.caption, { color: colors.text, textAlign: 'center', marginTop: 8 }]}>{g.text}</Text>
            </View>
          </Animated.View>
        ))}
      </View>
      {doc.sections.map((s, i) => (
        <Rise key={s.title} order={5 + Math.min(i, 3)}>
          <Card style={{ marginTop: 16 }}>
            <Text accessibilityRole="header" style={[type.h2, { color: colors.text, marginBottom: 12 }]}>
              {s.title}
            </Text>
            {s.body.map((b, n) =>
              typeof b === 'string' ? (
                <Text key={n} selectable style={[type.bodySm, { color: colors.text, marginBottom: 10 }]}>
                  {b}
                </Text>
              ) : (
                b.map((line) => (
                  <View key={line} accessible accessibilityLabel={line} style={{ flexDirection: 'row', marginBottom: 10 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: 8, marginRight: 12 }} />
                    <Text style={[type.bodySm, { color: colors.text, flex: 1 }]}>{line}</Text>
                  </View>
                ))
              ),
            )}
          </Card>
        </Rise>
      ))}
    </Screen>
  );
}

function Rise({ order, children }: { order: number; children: ReactNode }) {
  return <Animated.View entering={riseIn(order * 70, 16)}>{children}</Animated.View>;
}

export function PrivacyPolicyScreen() {
  return <Legal doc={PRIVACY} icon="shield-checkmark-outline" />;
}

export function TermsScreen() {
  return <Legal doc={TERMS} icon="reader-outline" />;
}
