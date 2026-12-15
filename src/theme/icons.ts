import type { Ionicons } from '@expo/vector-icons';

import type { ItemKind, StoryItem, TravelMode } from '@/models';

/**
 * One icon per concept, used everywhere that concept appears (chips, list rows, editors).
 * UI chrome uses these outline icons; emoji are kept only for content people create themselves
 * (an activity card's art, a chat message).
 */
export type IconName = keyof typeof Ionicons.glyphMap;

export const ITEM_KIND_ICON: Record<ItemKind, IconName> = {
  activity: 'ticket-outline',
  food: 'restaurant-outline',
  lodging: 'bed-outline',
  transport: 'train-outline',
  free: 'leaf-outline',
};

export const TRAVEL_MODE_ICON: Record<TravelMode, IconName> = {
  walk: 'walk-outline',
  transit: 'subway-outline',
};

export const MEMORY_KIND_ICON: Record<StoryItem['kind'], IconName> = {
  photo: 'camera-outline',
  checkin: 'location-outline',
  note: 'create-outline',
};
