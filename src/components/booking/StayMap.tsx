import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import MapView, { Marker } from 'react-native-maps';

import { useTheme } from '@/theme/theme';
import { StayMapGrid } from './StayMapGrid';
import { StayMapProps, StayPin, stayPinLabel } from './StayPin';

/**
 * Google Maps on Android needs an API key in a standalone build (Expo Go brings its own). Without
 * one the map would render blank, so such a build shows the grid stand-in instead.
 */
const ANDROID_MAP_UNAVAILABLE =
  Platform.OS === 'android' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  !(Constants.expoConfig?.android?.config?.googleMaps?.apiKey ?? '');

export function StayMap(props: StayMapProps) {
  return ANDROID_MAP_UNAVAILABLE ? <StayMapGrid {...props} /> : <LiveMap {...props} />;
}

/**
 * The live map (Apple Maps on iPhone, Google Maps on Android) with one price pin per listing.
 *
 * Linking with the list runs both ways through `selectedId`:
 *   list → map   when the selection changes, the map glides to that pin and the pin turns black;
 *   map → list   tapping a pin calls `onSelect`, and the screen scrolls the list to that card.
 */
function LiveMap({ listings, selectedId, onSelect, onMapPress, region, style }: StayMapProps) {
  const { isDark } = useTheme();
  const map = useRef<MapView>(null);
  const selected = listings.find((l) => l.id === selectedId);
  const selLat = selected?.lat;
  const selLng = selected?.lng;

  // Custom pins are drawn live for a moment, then frozen. Freezing keeps the map smooth; drawing
  // live first avoids Android snapshotting a pin before it has laid out (which shows it blank).
  const drawKey = `${selectedId ?? ''}|${listings.map((l) => l.id).join(',')}`;
  const [settledKey, setSettledKey] = useState('');
  const live = settledKey !== drawKey;
  useEffect(() => {
    const t = setTimeout(() => setSettledKey(drawKey), 600);
    return () => clearTimeout(t);
  }, [drawKey]);

  // Refit whenever the set of listings (and so the region) changes.
  useEffect(() => {
    map.current?.animateToRegion(region, 350);
  }, [region]);

  // Glide to the selected pin, a little closer in than the overview.
  useEffect(() => {
    if (selLat == null || selLng == null) return;
    map.current?.animateToRegion({ latitude: selLat, longitude: selLng, latitudeDelta: region.latitudeDelta * 0.6, longitudeDelta: region.longitudeDelta * 0.6 }, 350);
  }, [selLat, selLng, region]);

  return (
    <MapView ref={map} style={style} initialRegion={region} userInterfaceStyle={isDark ? 'dark' : 'light'} toolbarEnabled={false} rotateEnabled={false} pitchEnabled={false} showsCompass={false}
      onPress={(e) => {
        // Android also reports pin taps here; only a tap on the map itself closes the preview.
        if ((e.nativeEvent as { action?: string }).action !== 'marker-press') onMapPress?.();
      }}
    >
      {listings.map((l) => {
        const on = l.id === selectedId;
        return (
          <Marker
            key={l.id}
            coordinate={{ latitude: l.lat, longitude: l.lng }}
            onPress={() => onSelect(l.id)}
            tracksViewChanges={live}
            zIndex={on ? 10 : 1}
            accessibilityLabel={stayPinLabel(l, on)}
          >
            <StayPin listing={l} selected={on} />
          </Marker>
        );
      })}
    </MapView>
  );
}
