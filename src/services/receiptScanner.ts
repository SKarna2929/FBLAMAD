import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import { OcrLine, parseReceipt, ParsedReceipt } from '@/logic/receipt';
import { ActionError } from './me';

/**
 * Receipt photos: take or pick one, then read it on the phone with text recognition (Google ML Kit).
 * Nothing leaves the device. The reading itself is pure logic in `logic/receipt.ts`.
 *
 * Recognition is native code, so it exists only in an installed build (EAS APK or dev build): not in
 * Expo Go and not on the web. There, `receiptScanAvailable()` is false and the form explains why.
 */

type RecognizeText = typeof import('@infinitered/react-native-mlkit-text-recognition').recognizeText;

let recognize: RecognizeText | null | undefined;

/** The recognizer, loaded only when its native half is in this build (importing it otherwise throws). */
function recognizer(): RecognizeText | null {
  if (recognize !== undefined) return recognize;
  recognize = null;
  if (requireOptionalNativeModule('RNMLKitTextRecognition') == null) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    recognize = (require('@infinitered/react-native-mlkit-text-recognition') as { recognizeText: RecognizeText }).recognizeText;
  } catch {
    recognize = null;
  }
  return recognize;
}

/** Said when this build has no text reader: it's how the app was opened, not a missing setup step. */
export const SCAN_UNAVAILABLE = 'Receipt scanning can’t run in Expo Go or on the web. It works in the installed Atlas app. For now, type the amount.';

/** True when this build can read receipt photos. */
export function receiptScanAvailable(): boolean {
  return recognizer() !== null;
}

export interface ScannedReceipt {
  /** The photo, for showing next to what was read. */
  uri: string;
  receipt: ParsedReceipt;
}

/** Wide enough for small receipt print, small enough to read in about a second. */
const READ_WIDTH = 1600;

/**
 * Takes a photo (or picks one) and reads it. Resolves null if the person backs out.
 * Throws an ActionError with a sentence to show when access is off or the photo can't be read.
 */
export async function scanReceipt(source: 'camera' | 'library'): Promise<ScannedReceipt | null> {
  const read = recognizer();
  if (!read) throw new ActionError(SCAN_UNAVAILABLE);
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new ActionError(source === 'camera' ? 'Camera access is off. Turn it on in Settings to scan a receipt.' : 'Photo access is off. Turn it on in Settings to pick a receipt.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  const asset = result.canceled ? undefined : result.assets?.[0];
  if (!asset) return null;

  let uri = asset.uri;
  if (asset.width > READ_WIDTH) {
    const small = await manipulateAsync(asset.uri, [{ resize: { width: READ_WIDTH } }], { compress: 0.9, format: SaveFormat.JPEG });
    uri = small.uri;
  }

  let lines: OcrLine[];
  try {
    const text = await read(uri);
    lines = text.blocks.flatMap((b) => b.lines.map((l) => ({ text: l.text, left: l.frame.left, top: l.frame.top, right: l.frame.right, bottom: l.frame.bottom })));
  } catch {
    throw new ActionError('That photo couldn’t be read. Try again in good light, with the whole receipt flat in the frame.');
  }
  return { uri, receipt: parseReceipt(lines) };
}
