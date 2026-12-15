import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import type { AvatarBubble, Category, SocialPlatform } from '@/models';
import { bubbleFor } from '@/logic/avatar';

export const CATEGORY_BUBBLE: Record<Category, AvatarBubble> = {
  food: 'peach',
  sight: 'lilac',
  activity: 'sky',
  nightlife: 'night',
  nature: 'mint',
  shopping: 'bubblegum',
  other: 'sunbeam',
};

/**
 * Activity artwork: the category's gradient + a big emoji. Copyright-safe (no stock photos) and
 * consistent with the avatar bubbles used across the app.
 */
export function CardArt({
  category,
  emoji,
  size = 56,
  radius,
  platform,
  style,
}: {
  category: Category;
  emoji: string;
  size?: number;
  radius?: number;
  platform?: SocialPlatform;
  style?: StyleProp<ViewStyle>;
}) {
  const [c0, c1] = bubbleFor(CATEGORY_BUBBLE[category]).colors;
  return (
    <View style={[{ width: size, height: size, borderRadius: radius ?? size / 2.6, overflow: 'hidden' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={[c0, c1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: size * 0.48 }}>{emoji}</Text>
      </LinearGradient>
      {platform ? (
        <View style={{ position: 'absolute', right: 4, bottom: 4, width: Math.min(44, size * 0.32), height: Math.min(44, size * 0.32), borderRadius: size, backgroundColor: '#0B0B0C', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={platform === 'tiktok' ? 'logo-tiktok' : 'logo-instagram'} size={Math.min(26, size * 0.2)} color="#fff" />
        </View>
      ) : null}
    </View>
  );
}
