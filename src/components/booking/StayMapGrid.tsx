import { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/theme';
import { PressableScale } from '../PressableScale';
import { StayMapProps, StayPin, stayPinLabel } from './StayPin';

/**
 * Stand-in for the live map: the same pins, placed by latitude and longitude on a plain grid, with
 * the same selection behaviour. Used in the browser (the native map library doesn't run there) and on
 * an Android build that has no Google Maps key, so the screen always works.
 */
export function StayMapGrid({ listings, selectedId, onSelect, onMapPress, region, style }: StayMapProps) {
  const { colors, type } = useTheme();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const west = region.longitude - region.longitudeDelta / 2;
  const south = region.latitude - region.latitudeDelta / 2;

  return (
    <View style={[{ backgroundColor: colors.surfaceRaised, overflow: 'hidden' }, style]} onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onMapPress} accessible={false} importantForAccessibility="no" />
      {[0.25, 0.5, 0.75].map((f) => (
        <View key={`h${f}`} style={{ position: 'absolute', left: 0, right: 0, top: `${f * 100}%`, height: 1, backgroundColor: colors.border }} />
      ))}
      {[0.25, 0.5, 0.75].map((f) => (
        <View key={`v${f}`} style={{ position: 'absolute', top: 0, bottom: 0, left: `${f * 100}%`, width: 1, backgroundColor: colors.border }} />
      ))}
      {box.w > 0
        ? listings.map((l) => {
            const on = l.id === selectedId;
            const x = ((l.lng - west) / region.longitudeDelta) * box.w;
            const y = (1 - (l.lat - south) / region.latitudeDelta) * box.h;
            return (
              <PressableScale
                key={l.id}
                onPress={() => onSelect(l.id)}
                feedback="select"
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={stayPinLabel(l, on)}
                accessibilityState={{ selected: on }}
                style={{ position: 'absolute', left: x - 28, top: y - 16, zIndex: on ? 10 : 1 }}
              >
                <StayPin listing={l} selected={on} />
              </PressableScale>
            );
          })
        : null}
      <Text style={[type.micro, { position: 'absolute', left: 16, top: 12, color: colors.subtle }]}>Map preview · pins placed by location</Text>
    </View>
  );
}
