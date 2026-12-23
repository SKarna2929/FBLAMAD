/**
 * A basic filter for objectionable words in anything the crew can see. It runs on the phone before
 * a message, caption, name or title is saved. It catches slurs, explicit sexual words, strong
 * insults and "kill yourself" style abuse, including simple disguises (sh1t, f.u.c.k, fuuuck).
 * It can't judge meaning, so reporting and blocking are there for everything it misses.
 *
 * Whole words only, so Scunthorpe, Essex, "cocktails" and "Dick" (a name) are all fine.
 */
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

const WORDS = [
  '(mother|cluster)?fuck(s|er|ers|ed|ing|in|face|head|wit)?',
  '(bull|horse|dip)?shit(s|ty|head|heads|ter|ting)?',
  'bitch(es|y|ing)?',
  'cunts?',
  'ass ?holes?',
  'bastards?',
  'whores?',
  'sluts?',
  'cock ?suckers?',
  'dick ?heads?',
  'blow ?jobs?',
  'hand ?jobs?',
  'dildos?',
  'porn(o|hub)?',
  'nudes',
  'rap(e|es|ed|ist|ists|ing)',
  'nig+(er|ers|a|as|az)',
  'fag+(s|ot|ots)?',
  'retard(s|ed)?',
  'kikes?',
  'chinks?',
  'spics?',
  'wetbacks?',
  'gooks?',
  'pakis?',
  'tran+(y|ies)',
  'kys',
  'kill (yourself|urself|your self)',
];
const BLOCKED = new RegExp(`(?:^| )(?:${WORDS.join('|')})(?= |$)`);

/** Lower case, accents off, number-letters read as letters, everything else a space. */
function plain(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u200b-\u200d\ufeff]/g, '')
    .toLowerCase()
    .replace(/[a-z0-9@$!]+/g, (w) => (/[a-z]/.test(w) ? w.replace(/[!]+$/, '').replace(/[013457@$!]/g, (c) => LEET[c]) : w))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isObjectionable(text: string | null | undefined): boolean {
  if (!text) return false;
  const base = plain(text);
  // "f u c k" / "f.u.c.k": join runs of three or more single letters.
  const joined = base.replace(/\b(?:[a-z] ){2,}[a-z]\b/g, (run) => run.replace(/ /g, ''));
  return [base, joined].some((s) => BLOCKED.test(s) || BLOCKED.test(s.replace(/([a-z])\1{2,}/g, '$1')));
}

export const OBJECTIONABLE = 'That includes words that aren’t allowed on Atlas. Please rephrase it.';
