import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import type { BookingInput } from './importService';
import { ActionError } from './me';

/** Wide enough to read confirmation print, small enough to send quickly. */
const READ_WIDTH = 1600;
const PDF_LIMIT = 8 * 1024 * 1024;

/** A screenshot of a confirmation, as a JPEG for the AI to read. Null when the user cancels. */
export async function pickBookingScreenshot(): Promise<BookingInput | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const asset = result.canceled ? undefined : result.assets?.[0];
  if (!asset) return null;
  const out = await manipulateAsync(asset.uri, asset.width > READ_WIDTH ? [{ resize: { width: READ_WIDTH } }] : [], {
    compress: 0.85,
    format: SaveFormat.JPEG,
    base64: true,
  });
  if (!out.base64) throw new ActionError('Couldn’t open that picture. Try another.');
  return { image: { mediaType: 'image/jpeg', data: out.base64 } };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new ActionError('Couldn’t open that file.'));
    reader.onload = () => {
      const url = String(reader.result ?? '');
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
}

/** A PDF confirmation (up to 8 MB). Null when the user cancels. */
export async function pickBookingPdf(): Promise<BookingInput | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  const asset = result.canceled ? undefined : result.assets?.[0];
  if (!asset) return null;
  if (asset.size != null && asset.size > PDF_LIMIT) throw new ActionError('That PDF is too large (8 MB max).');
  const blob = await (await fetch(asset.uri)).blob();
  if (blob.size > PDF_LIMIT) throw new ActionError('That PDF is too large (8 MB max).');
  return { pdf: { data: await blobToBase64(blob) } };
}
