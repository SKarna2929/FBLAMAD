import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { formatCents } from '@/logic/money';
import { stayTotalCents } from '@/logic/staySearch';
import type { StayListing } from '@/models/booking';
import { brand } from '@/theme/colors';
import { covers } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import { IconButton } from '../IconButton';
import { PrimaryButton } from '../PrimaryButton';
import { SaveButton } from './SaveButton';

/**
 * The short version of a stay — photo, name, rating, where, price — with its two actions: save it,
 * or add it to the plan. Used as the card that slides up from a map pin, and inside sheets.
 */
export function StayPreview({
  listing,
  nights,
  saved,
  onToggleSave,
  onAdd,
  onClose,
  framed = true,
}: {
  listing: StayListing;
  nights: number;
  saved: boolean;
  onToggleSave: () => void;
  onAdd: () => void;
  onClose?: () => void;
  /** Draw its own border and background (off when it sits inside a sheet). */
  framed?: boolean;
}) {
  const { colors, type, highContrast } = useTheme();
  const hotel = listing.kind === 'hotel';
  return (
    <View
      style={[
        framed && styles.frame,
        framed && { backgroundColor: colors.surface, borderColor: highContrast ? colors.outline : colors.border, borderWidth: highContrast ? 1.5 : 1 },
      ]}
    >
      <View style={styles.row}>
        <View aria-hidden style={styles.thumb}>
          <Image source={covers[listing.coverKey]} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }} accessible accessibilityLabel={`${listing.name}. ${hotel ? 'Hotel' : 'Rental'} in ${listing.area}. Rated ${listing.rating.toFixed(1)}. ${formatCents(listing.nightlyCents, { whole: true })} a night, ${formatCents(stayTotalCents(listing, nights), { whole: true })} total.`}>
          <Text style={[type.h3, { color: colors.text }]} numberOfLines={2}>
            {listing.name}
          </Text>
          <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]} numberOfLines={1}>
            {hotel ? 'Hotel' : 'Rental'} · {listing.area}
          </Text>
          <View style={[styles.row, { marginTop: 4, flexWrap: 'wrap' }]}>
            <Ionicons name="star" size={12} color={colors.text} style={{ marginRight: 4 }} />
            <Text style={[type.caption, { color: colors.text, marginRight: 8 }]}>{listing.rating.toFixed(1)}</Text>
            <Text style={[type.caption, { color: colors.subtle }]}>
              {formatCents(listing.nightlyCents, { whole: true })} night · {formatCents(stayTotalCents(listing, nights), { whole: true })} total
            </Text>
          </View>
        </View>
        {onClose ? <IconButton icon="close" size={40} accessibilityLabel="Close preview" onPress={onClose} style={{ marginLeft: 8, alignSelf: 'flex-start' }} /> : null}
      </View>
      <View style={[styles.row, { marginTop: 16, gap: 12 }]}>
        <SaveButton saved={saved} name={listing.name} onPress={onToggleSave} style={{ width: 48, height: 48, borderRadius: 24 }} />
        <PrimaryButton label="Add to plan" icon="add" size="md" style={{ flex: 1 }} onPress={onAdd} accessibilityHint="Adds this stay to the trip plan as a proposal for the crew. It does not reserve or pay for anything." />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 20, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden', backgroundColor: brand.inkSoft },
});
