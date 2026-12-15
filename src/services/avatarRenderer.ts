import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';

import type { AvatarConfig } from '@/models';
import { avatarKey } from '@/logic/avatar';

/**
 * Turns an AvatarConfig into an SVG string using DiceBear's "Avataaars" style
 * (art by Pablo Stanley — free for personal and commercial use; see README credits).
 *
 * `framing` zooms the art: 'bust' shows head + shoulders, 'face' crops in for
 * eye/mouth/brow thumbnails, 'head' keeps the full hair/hat visible.
 */
export type AvatarFraming = 'bust' | 'head' | 'face';

const FRAMING: Record<AvatarFraming, { scale: number; translateY: number }> = {
  bust: { scale: 100, translateY: 0 },
  head: { scale: 118, translateY: 6 },
  face: { scale: 175, translateY: 9 },
};

const CACHE_LIMIT = 240;
const cache = new Map<string, string>();

const METADATA_RE = /<metadata[\s\S]*?<\/metadata>/;

export function renderAvatarSvg(config: AvatarConfig, framing: AvatarFraming = 'bust'): string {
  const key = `${framing}#${avatarKey(config)}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }

  const { scale, translateY } = FRAMING[framing];
  const svg = createAvatar(avataaars, {
    seed: 'together-we-go',
    clip: false,
    randomizeIds: true,
    scale,
    translateY,
    backgroundColor: ['transparent'],
    skinColor: [config.skin],
    top: config.top === 'none' ? undefined : [config.top],
    topProbability: config.top === 'none' ? 0 : 100,
    hairColor: [config.hairColor],
    hatColor: [config.hatColor],
    eyes: [config.eyes],
    eyebrows: [config.eyebrows],
    mouth: [config.mouth],
    facialHair: config.facialHair === 'none' ? undefined : [config.facialHair],
    facialHairProbability: config.facialHair === 'none' ? 0 : 100,
    facialHairColor: [config.hairColor],
    accessories: config.accessory === 'none' ? undefined : [config.accessory],
    accessoriesProbability: config.accessory === 'none' ? 0 : 100,
    accessoriesColor: [config.accessoryColor],
    clothing: [config.clothing],
    clothesColor: [config.clothesColor],
    clothingGraphic: [config.graphic],
  })
    .toString()
    // The RDF license block is credited in the README; react-native-svg can't render it.
    .replace(METADATA_RE, '');

  cache.set(key, svg);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return svg;
}
