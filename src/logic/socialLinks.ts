/**
 * Direct deep links into social apps — pure, so they're unit-tested.
 *
 * These are the platforms' own documented "share" entry points. They open the installed app
 * (WhatsApp, X) straight into a pre-filled compose screen, and fall back to the platform's
 * website when the app isn't installed. They work in Expo Go on both iPhone and Android, with no
 * native module and no API key, so the integration works at the venue on any phone.
 *
 *   WhatsApp: https://wa.me/?text=<message>                 (WhatsApp "Click to chat" docs)
 *   X:        https://twitter.com/intent/tweet?text=<post>  (X "Web Intent" docs)
 *
 * Nothing is ever sent automatically: the person always taps Send / Post inside that app.
 */

export type SocialTarget = 'whatsapp' | 'x';

/** X counts at most 280 characters per post. */
export const X_MAX_CHARS = 280;
/** Keep WhatsApp prefills reasonable; URLs over ~2 000 chars are unreliable on some phones. */
export const WHATSAPP_MAX_CHARS = 1000;

const ELLIPSIS = '…';

/** Collapses runs of spaces/tabs, trims, and cuts to `max` characters (code points) with an ellipsis. */
export function clampText(text: string, max: number): string {
  const clean = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const chars = Array.from(clean); // code points, so emoji are never split in half
  if (chars.length <= max) return clean;
  return chars.slice(0, Math.max(0, max - 1)).join('').trimEnd() + ELLIPSIS;
}

export function whatsappShareUrl(message: string): string {
  const text = clampText(message, WHATSAPP_MAX_CHARS);
  if (!text) throw new Error('Nothing to share.');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function xShareUrl(post: string, hashtags: string[] = []): string {
  const tags = hashtags
    .map((t) => t.replace(/[^A-Za-z0-9_]/g, ''))
    .filter((t) => t.length > 0)
    .map((t) => `#${t}`);
  const suffix = tags.length ? ` ${tags.join(' ')}` : '';
  const text = clampText(post, X_MAX_CHARS - Array.from(suffix).length) + suffix;
  if (!text.trim()) throw new Error('Nothing to share.');
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

export function socialShareUrl(target: SocialTarget, message: string, hashtags: string[] = []): string {
  return target === 'whatsapp' ? whatsappShareUrl(message) : xShareUrl(message, hashtags);
}

/** The invite message — the code is spaced the same way the app shows it. */
export function inviteMessage(tripName: string, formattedCode: string): string {
  return `Join my trip “${tripName}” on Together We Go! Open the app → Join a trip → code ${formattedCode}`;
}

export type RecapFacts = { name: string; destination: string; days: number; photos: number; places: number; travelers: number };

/** A short, human recap for a post or a group chat. */
export function recapMessage(f: RecapFacts): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return `${f.name} in ${f.destination}: ${plural(f.days, 'day')}, ${plural(f.places, 'place')}, ${plural(f.photos, 'photo')} and ${plural(f.travelers, 'traveler')}. Planned together on Together We Go.`;
}
