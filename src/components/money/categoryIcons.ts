import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

import type { SpendCategory } from '@/models';

export const CATEGORY_ICONS: Record<SpendCategory, ComponentProps<typeof Ionicons>['name']> = {
  food: 'restaurant-outline',
  stay: 'bed-outline',
  transport: 'car-outline',
  activities: 'ticket-outline',
  shopping: 'bag-handle-outline',
  other: 'ellipsis-horizontal',
};
