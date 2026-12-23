import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import type { Doc, Place, StoryItem, Trip } from '@/models';
import { paths } from '@/data/paths';
import { getStore } from '@/data/session';
import { isoFromEpoch } from '@/logic/dates';
import { postExpireAtMs } from '@/logic/tripBurn';
import { ActionError, me } from './me';
import { newId } from './ids';
import { Validator } from './validator';

/**
 * Story Board memories. A photo becomes a small (≤ 100 KB) thumbnail that the crew can see;
 * the full-resolution original never leaves the device — its local URI is kept under `local/`,
 * which the sync outbox ignores by design.
 */

export interface LocalPhoto extends Doc {
  uri: string;
}

export interface PickedPhoto {
  thumbBase64: string;
  originalUri: string;
  takenAt: number;
}

export async function pickPhoto(source: 'library' | 'camera'): Promise<PickedPhoto | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new ActionError(source === 'camera' ? 'Camera access is off. Turn it on in Settings to take a photo.' : 'Photo access is off. Turn it on in Settings to add photos.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: true, allowsEditing: false };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const thumbBase64 = await makeThumb(asset.uri);
  return { thumbBase64, originalUri: asset.uri, takenAt: exifTime(asset.exif) ?? Date.now() };
}

async function makeThumb(uri: string): Promise<string> {
  for (const [width, compress] of [[480, 0.6], [360, 0.45], [280, 0.35]] as const) {
    const out = await manipulateAsync(uri, [{ resize: { width } }], { compress, format: SaveFormat.JPEG, base64: true });
    if (out.base64 && !Validator.thumbSize(out.base64)) return out.base64;
  }
  throw new ActionError('That photo is too large to share. Try another.');
}

/** EXIF "2026:04:21 14:03:22" → epoch ms (local time). */
function exifTime(exif: Record<string, unknown> | null | undefined): number | null {
  const raw = exif?.DateTimeOriginal ?? exif?.DateTime;
  if (typeof raw !== 'string') return null;
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(raw);
  if (!m) return null;
  const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
  return Number.isFinite(t) ? t : null;
}

export interface MemoryDraft {
  kind: StoryItem['kind'];
  caption?: string;
  placeName?: string | null;
  location?: Place | null;
  photo?: PickedPhoto | null;
  itemId?: string | null;
}

export function addMemory(trip: Trip, draft: MemoryDraft, now = Date.now()): StoryItem {
  const caption = draft.caption ? Validator.sanitize(draft.caption) : undefined;
  const place = draft.placeName ? Validator.sanitize(draft.placeName) : null;
  if (draft.kind === 'note' && !caption) throw new ActionError('Write a note first.');
  if (draft.kind === 'checkin' && !place) throw new ActionError('Name the place you’re checking in to.');
  if (draft.kind === 'photo' && !draft.photo) throw new ActionError('Pick a photo first.');
  const err = Validator.maxLen(caption, 280, 'Caption') ?? Validator.maxLen(place, 60, 'Place') ?? Validator.clean(caption) ?? Validator.clean(place) ?? Validator.thumbSize(draft.photo?.thumbBase64);
  if (err) throw new ActionError(err);

  const takenAt = draft.photo?.takenAt ?? now;
  const post: StoryItem = {
    id: newId(),
    tripId: trip.id,
    authorUid: me().uid,
    kind: draft.kind,
    takenAt,
    day: isoFromEpoch(takenAt),
    caption,
    placeName: place,
    location: draft.location ?? (place ? { name: place } : null),
    thumbBase64: draft.photo?.thumbBase64 ?? null,
    coverKey: null,
    itemId: draft.itemId ?? null,
    expireAtMs: postExpireAtMs(trip),
    createdAt: now,
    updatedAt: now,
  };
  const store = getStore();
  store.batch(() => {
    store.set(paths.doc(trip.id, 'posts', post.id), post);
    if (draft.photo) store.set<LocalPhoto>(paths.local(`photos/${post.id}`), { id: post.id, uri: draft.photo.originalUri, updatedAt: now });
  });
  return post;
}

export function deleteMemory(trip: Trip, post: StoryItem): void {
  const uid = me().uid;
  if (post.authorUid !== uid && trip.organizerUid !== uid) throw new ActionError('Only the author (or the organizer) can delete this.');
  const store = getStore();
  store.batch(() => {
    store.remove(paths.doc(trip.id, 'posts', post.id));
    store.remove(paths.local(`photos/${post.id}`));
  });
}
