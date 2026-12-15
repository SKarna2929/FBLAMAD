import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AIRPORTS } from '@/data/airports';
import type { PlaceSuggestion } from '@/logic/places';
import { searchPlaces } from '@/services/placeService';
import { useTheme } from '@/theme/theme';
import { Divider, ListRow } from '../ListRow';
import { Sheet } from '../Sheet';

export interface PickedPlace {
  name: string;
  lat: number;
  lng: number;
}

interface Option {
  key: string;
  label: string;
  sublabel: string;
  icon: 'airplane-outline' | 'location-outline' | 'time-outline' | 'flag-outline';
  place: PickedPlace;
}

/** Airports whose code or city starts with what was typed — instant, and works offline. */
function airportMatches(query: string): Option[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return AIRPORTS.filter((a) => a.code.toLowerCase() === q || a.city.toLowerCase().startsWith(q))
    .slice(0, 4)
    .map((a) => ({ key: `ap-${a.code}`, label: `${a.city} (${a.code})`, sublabel: 'Airport', icon: 'airplane-outline' as const, place: { name: a.city, lat: a.lat, lng: a.lng } }));
}

/**
 * Pick a city or airport: airport codes and city names match instantly from the app's own list,
 * and anywhere else on Earth comes from the destination search when there is signal.
 */
export function PlacePickerSheet({
  visible,
  title,
  onClose,
  onPick,
  shortcuts = [],
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onPick: (place: PickedPlace) => void;
  /** Shown before anything is typed (e.g. "Last time: Austin", "Trip destination: Kyoto"). */
  shortcuts?: { label: string; sublabel: string; place: PickedPlace }[];
}) {
  const { colors, type, highContrast } = useTheme();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ key: string; places: PlaceSuggestion[]; offline: boolean } | null>(null);
  const query = text.trim();

  useEffect(() => {
    if (query.length < 2) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(query, ctrl.signal)
        .then((r) => setFound({ key: query, ...r }))
        .catch(() => undefined);
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const searching = query.length >= 2 && found?.key !== query;
  const options = useMemo<Option[]>(() => {
    if (query.length < 2) return shortcuts.map((s, i) => ({ key: `sc-${i}`, label: s.label, sublabel: s.sublabel, icon: i === 0 ? 'time-outline' : 'flag-outline', place: s.place }));
    const airports = airportMatches(query);
    const places = found?.key === query ? found.places : [];
    const seen = new Set(airports.map((a) => a.place.name.toLowerCase()));
    return [
      ...airports,
      ...places
        .filter((p) => !seen.has(p.name.toLowerCase()))
        .map((p) => ({ key: `pl-${p.id}`, label: p.name, sublabel: p.subtitle, icon: 'location-outline' as const, place: { name: p.name, lat: p.lat, lng: p.lng } })),
    ];
  }, [query, found, shortcuts]);

  const close = () => {
    setText('');
    onClose();
  };
  const pick = (p: PickedPlace) => {
    setText('');
    onPick(p);
  };

  return (
    <Sheet visible={visible} onClose={close} title={title}>
      <View style={[styles.search, { backgroundColor: colors.surfaceRaised, borderColor: highContrast ? colors.outline : 'transparent' }]}>
        <Ionicons name="search-outline" size={20} color={colors.text} style={{ marginLeft: 16, marginRight: 8 }} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="City or airport code"
          placeholderTextColor={colors.subtle}
          accessibilityLabel={`${title}: city or airport code`}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          style={[type.body, styles.input, { color: colors.text }]}
        />
        {searching ? <ActivityIndicator color={colors.subtle} style={{ marginRight: 16 }} /> : null}
      </View>
      {found?.key === query && found.offline ? <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>Offline — showing places saved in the app.</Text> : null}
      <View style={{ marginTop: 8 }}>
        {options.length === 0 && query.length >= 2 && !searching ? <Text style={[type.body, { color: colors.subtle, paddingVertical: 16 }]}>No places match “{query}”.</Text> : null}
        {options.length === 0 && query.length < 2 ? <Text style={[type.body, { color: colors.subtle, paddingVertical: 16 }]}>Type a city, or an airport code like JFK.</Text> : null}
        {options.map((o, i) => (
          <View key={o.key}>
            {i > 0 ? <Divider /> : null}
            <ListRow icon={o.icon} label={o.label} sublabel={o.sublabel} onPress={() => pick(o.place)} />
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 24, borderWidth: 1.5 },
  input: { flex: 1, minHeight: 48, paddingVertical: 8, outlineStyle: 'none' } as object,
});
