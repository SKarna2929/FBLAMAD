import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { formatCents } from '@/logic/money';
import { stayTotalCents } from '@/logic/staySearch';
import type { StayListing } from '@/models/booking';
import { brand, sand } from '@/theme/colors';
import { covers } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import { PressableScale } from '../PressableScale';
import { PHOTO_SCRIM } from '../tripLook';
import { SaveButton } from './SaveButton';

export function stayCardLabel(listing: StayListing, nights: number): string {
  return `${listing.name}. ${listing.kind === 'hotel' ? 'Hotel' : 'Rental'} in ${listing.area}, sleeps ${listing.sleeps}. Rated ${listing.rating.toFixed(1)} out of 5 from ${listing.reviews} reviews. ${formatCents(listing.nightlyCents, { whole: true })} a night, ${formatCents(stayTotalCents(listing, nights), { whole: true })} for ${nights} ${nights === 1 ? 'night' : 'nights'}.`;
}

/**
 * One stay in the results: the photo is the whole card, with the kind and rating on top and the
 * name, area and price on a dark fade at the bottom. The selected card gets an espresso ring. The
 * heart sits beside the card's button (not inside it), so screen readers reach both.
 */
export function StayCard({
  listing,
  nights,
  selected = false,
  saved,
  onToggleSave,
  onPress,
  style,
}: {
  listing: StayListing;
  nights: number;
  selected?: boolean;
  saved?: boolean;
  onToggleSave?: () => void;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, type, highContrast, textScale } = useTheme();
  const hotel = listing.kind === 'hotel';
  return (
    <View style={style}>
      <PressableScale
        onPress={onPress}
        scaleTo={0.99}
        feedback="select"
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={stayCardLabel(listing, nights)}
        accessibilityHint="Shows this stay’s details and the Add to plan button"
        style={[
          styles.card,
          {
            minHeight: Math.round(300 * textScale),
            borderWidth: selected ? 3 : highContrast ? 1.5 : 0,
            borderColor: selected ? colors.primary : colors.outline,
          },
        ]}
      >
        <Image source={covers[listing.coverKey]} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
        <LinearGradient colors={PHOTO_SCRIM} locations={[0.25, 0.5, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />

        <View style={styles.top}>
          <View style={styles.tag}>
            <Ionicons name={hotel ? 'bed' : 'home'} size={13} color={sand.ink} style={{ marginRight: 4 }} />
            <Text style={[type.caption, { color: sand.ink }]}>{hotel ? 'Hotel' : 'Rental'}</Text>
          </View>
          <View style={[styles.tag, { marginLeft: 8 }]}>
            <Ionicons name="star" size={13} color={sand.ink} style={{ marginRight: 4 }} />
            <Text style={[type.caption, { color: sand.ink }]}>{listing.rating.toFixed(1)}</Text>
          </View>
        </View>

        <View style={styles.foot}>
          <Text style={[type.h1, { color: '#FFFFFF' }]} numberOfLines={2}>
            {listing.name}
          </Text>
          <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.92)', marginTop: 4 }]} numberOfLines={2}>
            {listing.area} · sleeps {listing.sleeps}
          </Text>
          <View style={[styles.row, { marginTop: 10, alignItems: 'baseline', flexWrap: 'wrap' }]}>
            <Text style={[type.h3, { color: '#FFFFFF' }]}>{formatCents(listing.nightlyCents, { whole: true })}</Text>
            <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.92)', marginLeft: 4 }]}>night · {formatCents(stayTotalCents(listing, nights), { whole: true })} total</Text>
          </View>
        </View>
      </PressableScale>
      {onToggleSave ? <SaveButton saved={!!saved} name={listing.name} onPress={onToggleSave} style={styles.heart} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, overflow: 'hidden', backgroundColor: brand.inkSoft, justifyContent: 'space-between' },
  top: { flexDirection: 'row', padding: 14, paddingRight: 64 },
  tag: { flexDirection: 'row', alignItems: 'center', minHeight: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.92)' },
  foot: { padding: 18, paddingTop: 40 },
  row: { flexDirection: 'row', alignItems: 'center' },
  heart: { position: 'absolute', top: 12, right: 12 },
});
