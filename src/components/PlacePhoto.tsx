import { useEffect, useState } from 'react';
import { ImageStyle, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import type { Trip } from '@/models';
import { findPlacePhoto, PhotoPlace } from '@/services/placePhotoService';
import { sand } from '@/theme/colors';
import { tripCover } from '@/theme/images';
import { useTheme } from '@/theme/theme';

export type PhotoSource = number | { uri: string };

/** A real photo of `place`, looked up when `known` is missing. Null while looking, or when none exists. */
export function usePlacePhoto(place: PhotoPlace | null | undefined, known: PhotoSource | null): PhotoSource | null {
  // Keyed by the place, so a photo found for one place is never shown for another.
  const [found, setFound] = useState<{ key: string; url: string | null } | null>(null);
  const need = !known && !!place;
  const name = place?.name ?? '';
  const country = place?.country ?? null;
  const lat = place?.lat ?? 0;
  const lng = place?.lng ?? 0;
  const imageUrl = place?.imageUrl ?? null;
  const key = `${name}|${lat}|${lng}`;
  useEffect(() => {
    if (!need) return;
    let live = true;
    findPlacePhoto({ name, country, lat, lng, imageUrl }).then((url) => {
      if (live) setFound({ key, url });
    });
    return () => {
      live = false;
    };
  }, [need, key, name, country, lat, lng, imageUrl]);
  if (known) return known;
  return found?.key === key && found.url ? { uri: found.url } : null;
}

/** A trip's cover: always its own destination (see `tripCover`), looked up online when not saved. */
export function useTripPhoto(trip: Pick<Trip, 'coverKey' | 'coverUrl' | 'destinationKey' | 'place'>): PhotoSource | null {
  return usePlacePhoto(trip.place, tripCover(trip));
}

/**
 * Fills its box with the photo, or, when there is no real photo of the place, a plain tile with a
 * location pin. Never another place's picture.
 */
export function PhotoFill({ source, label, style, iconSize = 40 }: { source: PhotoSource | null; label?: string; style?: StyleProp<ImageStyle & ViewStyle>; iconSize?: number }) {
  const { colors } = useTheme();
  if (source) {
    return <Image source={source} style={[StyleSheet.absoluteFill, style]} contentFit="cover" transition={250} accessible={!!label} accessibilityLabel={label} alt={label ?? ''} />;
  }
  return (
    <LinearGradient colors={[sand.brown, sand.espresso]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.center, style]}>
      <View aria-hidden>
        <Ionicons name="location-outline" size={iconSize} color={colors.onPhotoSubtle} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
