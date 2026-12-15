import type { StyleProp, ViewStyle } from 'react-native';
import { Text, View } from 'react-native';

import { formatCents } from '@/logic/money';
import type { MapRegion, StayListing } from '@/models/booking';
import { useTheme } from '@/theme/theme';

/** What both map implementations (the real map, and the web preview) take. */
export interface StayMapProps {
  listings: StayListing[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Tapping the map itself, away from any pin (used to close the preview card). */
  onMapPress?: () => void;
  /** The area that shows every listing. The map refits to it when the listings change. */
  region: MapRegion;
  style?: StyleProp<ViewStyle>;
}

export function stayPinLabel(listing: StayListing, selected: boolean): string {
  return `${listing.name}, ${listing.kind === 'hotel' ? 'hotel' : 'rental'}, ${formatCents(listing.nightlyCents, { whole: true })} a night${selected ? ', selected' : ''}`;
}

/**
 * A listing's marker: a minimal price tag with a small point underneath. The selected one turns
 * solid black and grows a little, and its preview card opens, so selection never rests on colour.
 */
export function StayPin({ listing, selected }: { listing: StayListing; selected: boolean }) {
  const { colors, type, highContrast } = useTheme();
  const bg = selected ? colors.primary : colors.surface;
  const edge = selected ? colors.primary : highContrast ? colors.outline : colors.border;
  return (
    // Transparent padding makes the whole tap area at least 44 points tall.
    <View style={{ padding: 6, alignItems: 'center' }}>
      <View
        style={{
          minHeight: selected ? 34 : 30,
          paddingHorizontal: selected ? 12 : 10,
          borderRadius: 999,
          justifyContent: 'center',
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: edge,
        }}
      >
        <Text style={[selected ? type.label : type.caption, { color: selected ? colors.onPrimary : colors.text }]}>{formatCents(listing.nightlyCents, { whole: true })}</Text>
      </View>
      <View style={{ width: 8, height: 8, marginTop: -5, transform: [{ rotate: '45deg' }], backgroundColor: bg, borderRightWidth: 1, borderBottomWidth: 1, borderColor: edge }} />
    </View>
  );
}
