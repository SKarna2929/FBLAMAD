import type { RefObject } from 'react';
import { Linking, Platform, TurboModuleRegistry, ViewInstance } from 'react-native';
import Constants from 'expo-constants';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { getContentUriAsync } from 'expo-file-system/legacy';
import { captureRef } from 'react-native-view-shot';

import { socialShareUrl, type SocialTarget } from '@/logic/socialLinks';

import { ActionError } from './me';

/**
 * Social media integration.
 *
 *   Instagram Stories (direct): Android intent `com.instagram.share.ADD_TO_STORY` with the recap
 *     image as a content:// URI and read permission granted → Instagram opens straight into the
 *     Story composer with our card loaded. Meta asks for an app id in `source_application`
 *     (app.json → extra.metaAppId).
 *   Instagram Stories (direct, iPhone): react-native-share puts the image on the pasteboard under
 *     Instagram's own key and opens `instagram-stories://share?source_application=<Meta App ID>`.
 *     Needs (1) a Meta App ID in app.json → extra.metaAppId, (2) `instagram-stories` in
 *     ios.infoPlist.LSApplicationQueriesSchemes, and (3) the app's own build (EAS) — Expo Go doesn't
 *     contain the native module, so there it uses the share sheet.
 *   WhatsApp & X (direct, both platforms, Expo Go included): their documented share links open the
 *     app straight into a pre-filled message — trip invites and the recap text.
 *   TikTok & everything else: the system share sheet (TikTok appears as a target).
 *   Inbound: pasted TikTok / Instagram links become deck cards (see logic/linkIntake).
 *
 * If Instagram isn't installed, or the direct route isn't available on this build, we fall back to
 * the share sheet — so sharing always works.
 */

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const metaAppId = (Constants.expoConfig?.extra as { metaAppId?: string } | undefined)?.metaAppId ?? '';

export async function captureCard(ref: RefObject<ViewInstance | null>): Promise<string> {
  if (!ref.current) throw new ActionError('The recap card isn’t ready yet.');
  try {
    return await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
  } catch {
    throw new ActionError('Couldn’t create the recap image. Try again.');
  }
}

export type ShareResult = 'instagram' | 'sheet' | 'unavailable';

type RNShareModule = typeof import('react-native-share').default;
type StoriesSocial = import('react-native-share').Social.InstagramStories;

/**
 * react-native-share, loaded only when its native half is in this build. Importing it in Expo Go
 * would throw (it looks its native module up the moment it loads), so check first.
 */
function nativeShare(): RNShareModule | null {
  if (TurboModuleRegistry.get('RNShare') == null) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native-share') as { default: RNShareModule }).default;
  } catch {
    return null;
  }
}

/** True when this build can open the Instagram Stories composer directly on iPhone. */
export function canShareStoriesOnIos(): boolean {
  return Platform.OS === 'ios' && metaAppId !== '' && nativeShare() !== null;
}

export async function shareToInstagramStories(fileUri: string): Promise<ShareResult> {
  if (Platform.OS === 'android') {
    try {
      const contentUri = await getContentUriAsync(fileUri);
      await IntentLauncher.startActivityAsync('com.instagram.share.ADD_TO_STORY', {
        data: contentUri,
        type: 'image/png',
        flags: FLAG_GRANT_READ_URI_PERMISSION,
        packageName: 'com.instagram.android',
        extra: metaAppId ? { source_application: metaAppId } : undefined,
      });
      return 'instagram';
    } catch {
      // Instagram missing or intent refused → share sheet.
    }
  }
  if (Platform.OS === 'ios' && metaAppId) {
    const share = nativeShare();
    if (share) {
      try {
        if (await Linking.canOpenURL('instagram-stories://share')) {
          await share.shareSingle({
            social: share.Social.INSTAGRAM_STORIES as StoriesSocial,
            appId: metaAppId,
            backgroundImage: fileUri,
          });
          return 'instagram';
        }
      } catch {
        // Instagram missing or the share was refused → share sheet.
      }
    }
  }
  return shareSheet(fileUri, 'Share your trip recap');
}

export async function shareSheet(fileUri: string, dialogTitle: string): Promise<ShareResult> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  await Sharing.shareAsync(fileUri, { mimeType: 'image/png', dialogTitle, UTI: 'public.png' });
  return 'sheet';
}

/**
 * Opens WhatsApp or X straight into a pre-filled message (see logic/socialLinks). The app opens if
 * it's installed, otherwise the platform's website does. Works in Expo Go on iPhone and Android.
 */
export async function shareToSocialApp(target: SocialTarget, message: string, hashtags: string[] = []): Promise<void> {
  let url: string;
  try {
    url = socialShareUrl(target, message, hashtags);
  } catch {
    throw new ActionError('There’s nothing to share yet.');
  }
  try {
    await Linking.openURL(url);
  } catch {
    throw new ActionError(target === 'whatsapp' ? 'Couldn’t open WhatsApp.' : 'Couldn’t open X.');
  }
}

/** Opens a pasted social link in its app (or the browser). */
export async function openLink(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    throw new ActionError('Couldn’t open that link.');
  }
}
