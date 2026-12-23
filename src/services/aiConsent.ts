import AsyncStorage from '@react-native-async-storage/async-storage';

import { confirmAction } from './dialog';

/**
 * Asked once per account before the first AI import: Apple (guideline 5.1.2) wants people to agree
 * before anything of theirs is sent to an outside AI. Saying no sends nothing and asks again next time.
 */
export const aiConsentKey = (uid: string) => `ai_consent_v1:${uid}`;

export async function ensureAiConsent(uid: string): Promise<boolean> {
  if ((await AsyncStorage.getItem(aiConsentKey(uid)).catch(() => null)) === '1') return true;
  const ok = await confirmAction(
    'Send this to an AI?',
    'Atlas sends the link, text, screenshot or PDF you choose, plus your trip’s destination and dates, to Anthropic’s Claude to read it. Confirmations can include names and booking codes. Atlas doesn’t keep a copy. See the Privacy Policy in Profile.',
    'Allow',
    'default',
  );
  if (ok) await AsyncStorage.setItem(aiConsentKey(uid), '1').catch(() => undefined);
  return ok;
}
