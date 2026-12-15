import { StyleProp, View, ViewStyle } from 'react-native';

/**
 * A dashed rule — the tear line on a ticket, the dotted route between two times.
 * (A dashed border only draws reliably when it runs round all four sides, so this draws a
 * dashed box and shows just its top edge.)
 */
export function Dashes({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ height: 1, overflow: 'hidden' }, style]}>
      <View style={{ height: 3, borderWidth: 1, borderStyle: 'dashed', borderColor: color }} />
    </View>
  );
}
