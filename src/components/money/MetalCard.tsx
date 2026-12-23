import { ReactNode, useId } from 'react';
import { StyleSheet, Text, TextStyle, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, Pattern, Rect } from 'react-native-svg';

import type { CardFact, TripCardId } from '@/logic/tripCards';
import { Metal, metals } from '@/theme/metals';
import { useTheme } from '@/theme/theme';
import { useAmounts } from './amounts';

const MARK = require('../../../assets/brand/mark.png');

/** A card is the size of a real one: 85.6 × 54 mm. */
export const CARD_RATIO = 1.586;
/** Lettering on a card can grow a little; past this it would no longer fit the metal. */
const MAX_FONT = 1.2;

export const CARD_LOOK: Record<TripCardId, { label: string; metal: Metal }> = {
  mine: { label: 'My share', metal: metals.titanium },
  crew: { label: 'Crew total', metal: metals.champagne },
  paid: { label: 'You paid', metal: metals.graphite },
};

/** Lettering cut into the metal: a hairline of light under dark ink, or of shade under light ink. */
function engraved(metal: Metal): TextStyle {
  const lightInk = metal === metals.graphite;
  return { color: metal.ink, textShadowColor: lightInk ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 };
}

/** The blank: brushed metal with a bright bevel. `light` slides the band of light across it (-1…1). */
function Blank({ metal, width, height, light, children }: { metal: Metal; width: number; height: number; light?: SharedValue<number>; children: ReactNode }) {
  const { highContrast } = useTheme();
  const grain = `grain${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View style={[styles.blank, { width, height, borderRadius: width * 0.055, borderColor: highContrast ? metal.ink : metal.edge, backgroundColor: metal.stops[2] }]}>
      <LinearGradient colors={metal.stops} locations={[0, 0.3, 0.5, 0.76, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
        <Defs>
          <Pattern id={grain} width={width} height={7} patternUnits="userSpaceOnUse">
            <Line x1={0} x2={width} y1={0.5} y2={0.5} stroke="#FFFFFF" strokeOpacity={0.1} strokeWidth={0.6} />
            <Line x1={0} x2={width} y1={2.5} y2={2.5} stroke="#000000" strokeOpacity={0.05} strokeWidth={0.5} />
            <Line x1={0} x2={width} y1={5} y2={5} stroke="#FFFFFF" strokeOpacity={0.06} strokeWidth={0.5} />
          </Pattern>
        </Defs>
        <Rect width={width} height={height} fill={`url(#${grain})`} />
      </Svg>
      {/* Under the lettering, so a bright band never washes a word out. */}
      {light ? <Sheen metal={metal} width={width} height={height} light={light} /> : null}
      {children}
    </View>
  );
}

function Sheen({ metal, width, height, light }: { metal: Metal; width: number; height: number; light: SharedValue<number> }) {
  const band = width * 0.7;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (width - band) / 2 + light.value * width }, { rotate: '18deg' }] }));
  const peak = `rgba(255,255,255,${metal.sheen})`;
  return (
    <Animated.View pointerEvents="none" style={[styles.sheen, { width: band, height: height * 2, top: -height / 2 }, style]}>
      <LinearGradient colors={['rgba(255,255,255,0)', peak, 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

/** The Atlas globe and a flight path, engraved: every line is drawn twice, a hair apart. */
function Engraving({ metal, width, height }: { metal: Metal; width: number; height: number }) {
  const r = height * 0.62;
  const cx = width * 0.83;
  const cy = height * 0.6;
  const lines = (stroke: string, opacity: number, shift: number) => (
    <G stroke={stroke} strokeOpacity={opacity} strokeWidth={0.9} fill="none" y={shift}>
      <Circle cx={cx} cy={cy} r={r} />
      <Ellipse cx={cx} cy={cy} rx={r * 0.72} ry={r} />
      <Ellipse cx={cx} cy={cy} rx={r * 0.36} ry={r} />
      <Line x1={cx} x2={cx} y1={cy - r} y2={cy + r} />
      {[-0.66, -0.34, 0, 0.34, 0.66].map((k) => {
        const half = r * Math.sqrt(1 - k * k);
        return <Path key={k} d={`M${cx - half} ${cy + r * k} Q${cx} ${cy + r * k + r * 0.12} ${cx + half} ${cy + r * k}`} />;
      })}
      <Path d={`M${-width * 0.02} ${height * 0.7} Q${width * 0.4} ${height * 0.12} ${cx - r * 0.1} ${cy - r * 0.3}`} strokeDasharray="1.5 5" strokeWidth={1.4} strokeLinecap="round" />
    </G>
  );
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      {lines('#FFFFFF', metal === metals.graphite ? 0.08 : 0.5, 0.9)}
      {lines(metal.ink, metal === metals.graphite ? 0.16 : 0.15, 0)}
    </Svg>
  );
}

interface FrontProps {
  id: TripCardId;
  width: number;
  tripName: string;
  holder: string;
  dates: string;
  light?: SharedValue<number>;
}

export function CardFront({ id, width, tripName, holder, dates, light }: FrontProps) {
  const { type } = useTheme();
  const { label, metal } = CARD_LOOK[id];
  const height = width / CARD_RATIO;
  const ink = engraved(metal);
  return (
    <Blank metal={metal} width={width} height={height} light={light}>
      <Engraving metal={metal} width={width} height={height} />
      <View style={styles.face}>
        <View style={styles.between}>
          <Text maxFontSizeMultiplier={MAX_FONT} style={[type.h3, ink]}>
            {label}
          </Text>
          <Image source={MARK} tintColor={metal.ink} style={styles.mark} contentFit="contain" accessible={false} alt="" />
        </View>
        <View>
          <Text maxFontSizeMultiplier={MAX_FONT} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[type.h1, ink]}>
            {tripName}
          </Text>
          <View style={[styles.between, { marginTop: 8 }]}>
            <Text maxFontSizeMultiplier={MAX_FONT} numberOfLines={1} style={[type.label, ink, { flex: 1, marginRight: 12 }]}>
              {holder}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT} numberOfLines={1} style={[type.label, ink]}>
              {dates}
            </Text>
          </View>
        </View>
      </View>
    </Blank>
  );
}

/** The back: a dark stripe across the top, and the numbers behind the total. */
export function CardBack({ id, width, facts }: { id: TripCardId; width: number; facts: CardFact[] }) {
  const { type } = useTheme();
  const { money } = useAmounts();
  const { metal } = CARD_LOOK[id];
  const height = width / CARD_RATIO;
  const ink = engraved(metal);
  return (
    <Blank metal={metal} width={width} height={height}>
      <View style={[styles.stripe, { height: height * 0.17, top: height * 0.1 }]} />
      <View style={[styles.facts, { top: height * 0.33 }]}>
        {facts.map((f) => (
          <View key={f.label} style={styles.fact}>
            <Text maxFontSizeMultiplier={MAX_FONT} numberOfLines={1} style={[type.caption, ink]}>
              {f.label}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT} numberOfLines={1} adjustsFontSizeToFit style={[type.h2, ink]}>
              {f.cents == null ? f.count : money(f.cents, { whole: true })}
            </Text>
          </View>
        ))}
      </View>
    </Blank>
  );
}

/** A thumbnail of the card, for the header once the real one has scrolled away. */
export function MiniCard({ id, width = 54 }: { id: TripCardId; width?: number }) {
  const { metal } = CARD_LOOK[id];
  return (
    <View style={{ width, height: width / CARD_RATIO, borderRadius: 7, overflow: 'hidden', borderWidth: 1, borderColor: metal.edge }}>
      <LinearGradient colors={metal.stops} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Image source={MARK} tintColor={metal.ink} style={styles.miniMark} contentFit="contain" accessible={false} alt="" />
    </View>
  );
}

const styles = StyleSheet.create({
  blank: { overflow: 'hidden', borderWidth: 1 },
  sheen: { position: 'absolute', left: 0 },
  face: { flex: 1, padding: 20, justifyContent: 'space-between' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mark: { width: 44, height: 44, marginTop: -6, marginRight: -4, opacity: 0.86 },
  miniMark: { position: 'absolute', right: 3, top: 2, width: 16, height: 16, opacity: 0.8 },
  stripe: { position: 'absolute', left: 0, right: 0, backgroundColor: '#191614' },
  facts: { position: 'absolute', left: 20, right: 20, bottom: 12, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'space-around' },
  fact: { width: '50%', paddingRight: 8 },
});
