import { StyleProp, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import type { Category, ItineraryItem, SwipeCard } from '@/models';
import { CardArt } from './CardArt';

/** The category an itinerary item belongs to (from its deck card when it has one). */
export function itemCategory(item: Pick<ItineraryItem, 'kind' | 'cardId'>, cards: SwipeCard[]): Category {
  const card = item.cardId ? cards.find((c) => c.id === item.cardId) : undefined;
  if (card) return card.category;
  return item.kind === 'food' ? 'food' : 'activity';
}

/** A plan's picture: the real place photo from its deck card, otherwise the category artwork. */
export function ItemThumb({
  item,
  cards,
  width,
  height,
  radius = 18,
  style,
}: {
  item: Pick<ItineraryItem, 'kind' | 'cardId' | 'emoji'>;
  cards: SwipeCard[];
  width: number | `${number}%`;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const card = item.cardId ? cards.find((c) => c.id === item.cardId) : undefined;
  if (card?.imageUrl) {
    return (
      <View aria-hidden style={[{ width, height, borderRadius: radius, overflow: 'hidden', backgroundColor: '#D9DBE0' }, style]}>
        <Image source={{ uri: card.imageUrl }} style={{ flex: 1 }} contentFit="cover" transition={200} accessible={false} alt="" />
      </View>
    );
  }
  return <CardArt category={itemCategory(item, cards)} emoji={item.emoji} size={height} radius={radius} style={[{ width, height }, style]} />;
}
