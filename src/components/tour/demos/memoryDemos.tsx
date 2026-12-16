import { Text, View } from 'react-native';
import { Image } from 'expo-image';

import { images } from '@/theme/images';
import { useTheme } from '@/theme/theme';

import { Badge, Chip, Reveal, Stage, styles, useLoop } from './kit';
import type { DemoProps } from './types';

const PHOTOS = [images.homeHero, images.plan, images.swipe, images.story];

/** Memories: photos drop into the trip's story board. */
export function MemoryDemo(props: DemoProps) {
  const p = useLoop(props);
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 6 }]}>
        {PHOTOS.map((src, i) => (
          <Reveal key={i} p={p} at={0.06 + i * 0.12} from="down">
            <Image source={src} style={{ width: 54, height: 72, borderRadius: 10 }} contentFit="cover" />
          </Reveal>
        ))}
      </View>
      <Reveal p={p} at={0.6} from="up" style={{ marginTop: 8 }}>
        <Chip label="Added to the story" icon="images" tone="good" />
      </Reveal>
    </Stage>
  );
}

/** The recap: one card for the whole trip, ready to share. */
export function RecapShareDemo(props: DemoProps) {
  const p = useLoop(props);
  const { colors, type } = useTheme();
  return (
    <Stage size={props.size}>
      <View style={[styles.row, { gap: 14 }]}>
        <Reveal p={p} at={0.04} from="pop">
          <View style={{ width: 84, height: 112, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.primary }}>
            <Image source={images.story} style={{ width: '100%', height: 72 }} contentFit="cover" />
            <View style={{ padding: 6 }}>
              <Text style={[type.micro, { color: colors.onPrimary }]} numberOfLines={1}>
                Amalfi trip
              </Text>
            </View>
          </View>
        </Reveal>
        <View style={{ gap: 6 }}>
          {(['logo-instagram', 'logo-tiktok', 'logo-whatsapp', 'logo-x'] as const).map((icon, i) => (
            <Reveal key={icon} p={p} at={0.3 + i * 0.08} from="left">
              <Badge icon={icon} size={24} />
            </Reveal>
          ))}
        </View>
      </View>
    </Stage>
  );
}
