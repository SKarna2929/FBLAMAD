import { Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { Screen, SectionTitle } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import type { RootScreenProps } from '@/navigation/types';
import { useTheme } from '@/theme/theme';

/** In-app credits. The full list (every package and its license) is in docs/licenses.md. */
const SECTIONS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'How Atlas was made',
    rows: [
      ['Built with AI help', 'Our team directed Atlas and used Claude Code by Anthropic to write and test most of its code and to draft its documents.'],
      ['AI inside the app', 'Claude by Anthropic reads the links and bookings you choose to import. Trip Copilot runs on your phone and is not a chatbot.'],
    ],
  },
  {
    title: 'Artwork & type',
    rows: [
      ['Travel photography', 'Original AI-generated images made for this app — no stock photos'],
      ['Avatars', '“Avataaars” by Pablo Stanley, via DiceBear — free for personal and commercial use'],
      ['Icons', 'Ionicons (MIT) via @expo/vector-icons'],
      ['Typefaces', 'Instrument Serif (titles) and Plus Jakarta Sans (text) — SIL Open Font License 1.1'],
      ['Activity art & emoji', 'System emoji on category gradients, drawn in code'],
    ],
  },
  {
    title: 'Maps, places & photos',
    rows: [
      ['Destination search', 'Photon by Komoot. Data © OpenStreetMap contributors, ODbL'],
      ['Place photos & sights', 'Wikipedia and Wikimedia Commons, under each photo’s own free license'],
      ['Shared links', 'TikTok and YouTube public oEmbed'],
      ['Receipt scanning', 'Google ML Kit Text Recognition, on your phone'],
    ],
  },
  {
    title: 'Open-source software',
    rows: [
      ['Expo SDK & modules', 'MIT'],
      ['React & React Native', 'MIT'],
      ['React Navigation', 'MIT'],
      ['Reanimated, Gesture Handler, Worklets', 'MIT'],
      ['Supabase JS client', 'MIT'],
      ['Zustand', 'MIT'],
      ['react-native-svg, view-shot, qrcode-svg', 'MIT'],
      ['react-native-maps', 'MIT — maps © Apple (iPhone) / Google (Android) and their data providers'],
      ['@react-native-community/netinfo', 'MIT'],
    ],
  },
  {
    title: 'Trademarks',
    rows: [
      ['Instagram', 'A trademark of Meta Platforms, Inc. Used only to name the share destination.'],
      ['TikTok', 'A trademark of ByteDance Ltd. Used only to name the share destination.'],
      ['WhatsApp', 'A trademark of WhatsApp LLC (Meta). Used only to name the share destination.'],
      ['X', 'A trademark of X Corp. Used only to name the share destination.'],
      ['Google & Apple', 'Trademarks of Google LLC and Apple Inc. Used only to name their maps and phones.'],
    ],
  },
];

export default function CreditsScreen(_props: RootScreenProps<'Credits'>) {
  const { colors, type } = useTheme();
  return (
    <Screen>
      <TopBar title="Credits & licenses" />
      <Text style={[type.body, { color: colors.subtle }]}>Atlas — FBLA 2026-27 Mobile Application Development. Every package and asset is listed with its license in docs/licenses.md.</Text>
      {SECTIONS.map((s) => (
        <View key={s.title}>
          <SectionTitle title={s.title} />
          <Card>
            {s.rows.map(([k, v], i) => (
              <View key={k} style={{ marginTop: i ? 12 : 0 }}>
                <Text style={[type.label, { color: colors.text }]}>{k}</Text>
                <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>{v}</Text>
              </View>
            ))}
          </Card>
        </View>
      ))}
    </Screen>
  );
}
