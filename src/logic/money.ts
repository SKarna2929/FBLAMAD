/** Money display. All arithmetic happens on integer cents elsewhere; this only formats. */

export function formatCents(cents: number, opts: { whole?: boolean; sign?: boolean } = {}): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100);
  const rest = abs % 100;
  const grouped = dollars.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const body = opts.whole && rest === 0 ? `$${grouped}` : `$${grouped}.${String(rest).padStart(2, '0')}`;
  if (negative) return `−${body}`;
  return opts.sign && cents > 0 ? `+${body}` : body;
}

/** "$$" style cost tier for activity cards (per person). */
export function costSymbol(perPersonCents: number): string {
  if (perPersonCents <= 0) return 'Free';
  if (perPersonCents <= 2_500) return '$';
  if (perPersonCents <= 7_500) return '$$';
  if (perPersonCents <= 15_000) return '$$$';
  return '$$$$';
}

/** Cents → the editable string shown in an amount field ("12.5" → "12.50"). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Round-up division so a shared cost never under-collects. */
export function ceilDiv(cents: number, people: number): number {
  return people <= 0 ? cents : Math.ceil(cents / people);
}
