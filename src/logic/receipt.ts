/**
 * Reads a receipt from on-device text recognition: finds the total, the subtotal, tax and tip, the
 * items and the name of the place. Pure and synchronous; the camera and recognition live in
 * `services/receiptScanner.ts`.
 *
 * Recognition returns the name and the price of a row as separate pieces of text, in no particular
 * order, so the pieces are first put back into rows by where they sit on the photo.
 */

/** One piece of recognized text and where it sits on the photo (any unit, top-left origin). */
export interface OcrLine {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ReceiptItem {
  label: string;
  cents: number;
}

export interface ParsedReceipt {
  /** What was paid, in cents; null when no price could be read. */
  totalCents: number | null;
  subtotalCents: number | null;
  taxCents: number | null;
  tipCents: number | null;
  items: ReceiptItem[];
  /** The shop or restaurant, from the top of the receipt. */
  merchant: string | null;
  /**
   * Where the total came from: a printed total line, subtotal + tax + tip, or the items added up.
   * Null when nothing was found.
   */
  source: 'total' | 'parts' | 'items' | null;
  /** True when the printed parts (subtotal or items, tax, tip) add up to the total exactly. */
  checked: boolean;
}

const MAX_ITEMS = 40;

/**
 * A price: digits with exactly two decimals after a dot or comma, optional thousands separators,
 * optional currency and minus sign. Not part of a longer number (dates like 14.12.2026), and not a
 * percentage (TAX 8.25%).
 */
const PRICE = /(-\s?)?(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d+)([.,])(\d{2})(?![.,]?\d)(?!\s?%)(-)?/g;

/** Cents of the right-most price in some text, or null when there isn't one. */
export function parseAmount(text: string): number | null {
  let last: RegExpExecArray | null = null;
  for (const m of text.matchAll(PRICE)) last = m;
  if (!last) return null;
  const whole = parseInt(last[2].replace(/[.,]/g, ''), 10);
  const cents = whole * 100 + parseInt(last[4], 10);
  return last[1] || last[5] ? -cents : cents;
}

/** The text of a row with its price taken off, e.g. "Pizza Margherita" from "Pizza Margherita 12.00". */
function labelOf(text: string): string {
  let lastIndex = -1;
  for (const m of text.matchAll(PRICE)) lastIndex = m.index ?? -1;
  const label = lastIndex >= 0 ? text.slice(0, lastIndex) : text;
  return label.replace(/[$€£¥]|\b(USD|EUR|GBP)\b/gi, '').replace(/[\s:.*-]+$/, '').replace(/\s+/g, ' ').trim();
}

/** Puts pieces of text that sit side by side back into rows, top to bottom, left to right. */
export function toRows(lines: OcrLine[]): string[] {
  const sorted = lines
    .filter((l) => l.text.trim())
    .map((l) => ({ ...l, mid: (l.top + l.bottom) / 2, h: Math.max(1, l.bottom - l.top) }))
    .sort((a, b) => a.mid - b.mid);
  const rows: { mid: number; h: number; parts: typeof sorted }[] = [];
  for (const l of sorted) {
    const row = rows[rows.length - 1];
    // Same row when the centres are within about half a line of each other.
    if (row && Math.abs(l.mid - row.mid) <= Math.min(row.h, l.h) * 0.6) {
      row.parts.push(l);
      row.mid = row.parts.reduce((s, p) => s + p.mid, 0) / row.parts.length;
    } else {
      rows.push({ mid: l.mid, h: l.h, parts: [l] });
    }
  }
  return rows.map((r) =>
    r.parts
      .sort((a, b) => a.left - b.left)
      .map((p) => p.text.trim())
      .join(' '),
  );
}

type Kind = 'subtotal' | 'tax' | 'tip' | 'total' | 'payment' | 'discount' | 'item';

const SUBTOTAL = /\bSUB\s?-?\s?T[O0]TAL/;
const TAX = /\b(SALES\s+)?TAX\b|\bVAT\b|\bGST\b|\bHST\b|\bPST\b|\bIVA\b|\bMWST\b|\bTVA\b/;
const TAX_INCLUDED = /\bINCL|\bINCLUDING\b|\bWITH\b/;
const TIP = /\bTIP\b|\bGRATUITY\b|\bSERVICE\b/;
const TOTAL = /\b(GRAND\s+)?T[O0]TAL[E]?\b|\bAMOUNT\s+DUE\b|\bBALANCE\s+DUE\b|\bTOTAL\s+DUE\b|\bTO\s+PAY\b|\bSUMME\b/;
const NOT_TOTAL = /SAVING|SAVED|\bITEMS?\b|\bQTY\b|\bCOUNT\b|DISCOUNT/;
const PAYMENT = /\bCASH\b|\bCHANGE\b|\bVISA\b|MASTERCARD|\bAMEX\b|\bDEBIT\b|\bCREDIT\b|\bCARD\b|TENDER|\bPAID\b|\bPAYMENT\b|\bAUTH|APPROV|\bBALANCE\b|\bREFUND\b|\*{3,}/;
const DISCOUNT = /DISCOUNT|COUPON|SAVING|\bPROMO|\bOFF\b|\bDEAL\b/;

function kindOf(label: string, cents: number): Kind {
  const u = label.toUpperCase();
  if (SUBTOTAL.test(u)) return 'subtotal';
  const total = TOTAL.test(u) && !NOT_TOTAL.test(u);
  if (TAX.test(u) && !(total && TAX_INCLUDED.test(u))) return total && !/\bTAX\b/.test(u) ? 'total' : 'tax';
  if (TIP.test(u) && !total) return 'tip';
  if (total) return 'total';
  if (DISCOUNT.test(u) && !TOTAL.test(u)) return 'discount';
  if (PAYMENT.test(u) || NOT_TOTAL.test(u)) return 'payment';
  if (cents < 0) return 'discount';
  return 'item';
}

/** "2 x Sparkling water" → "Sparkling water ×2"; leaves other labels alone. */
function cleanItemLabel(label: string): string {
  const q = /^(\d{1,2})\s*[xX×@]\s+(.+)$/.exec(label) ?? /^(\d{1,2})\s+(?=[A-Za-z])(.+)$/.exec(label);
  if (q && parseInt(q[1], 10) > 1) return `${q[2].trim()} ×${parseInt(q[1], 10)}`;
  return (q ? q[2] : label).trim();
}

const NOT_A_NAME = /\b(TEL|PHONE|FAX|WWW|HTTP|\.COM|RECEIPT|INVOICE|WELCOME|ORDER|TABLE|SERVER|CASHIER|GUEST|CHECK)\b|@|\d{3}.?\d{3,4}|\d{1,2}[/.:-]\d{1,2}/i;
const ADDRESS = /\d+\s+\w+.*\b(ST|STREET|AVE|AVENUE|RD|ROAD|BLVD|DR|LANE|LN|WAY|VIA|RUE|STRASSE|PLAZA|SQ)\b|\b(VIA|RUE|CALLE)\b.*\d/i;

/** The place's name: the first wordy line at the top, before any prices. */
function merchantOf(rows: string[]): string | null {
  for (const row of rows.slice(0, 5)) {
    if (parseAmount(row) !== null) break;
    const letters = row.replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (letters.length < 3 || NOT_A_NAME.test(row) || ADDRESS.test(row)) continue;
    const name = row.replace(/[^A-Za-zÀ-ÿ0-9&'’ .-]/g, '').replace(/\s+/g, ' ').trim();
    if (!name) continue;
    const shouting = name === name.toUpperCase();
    const pretty = shouting ? name.toLowerCase().replace(/(^|[\s-])([a-zà-ÿ])/g, (_, sep: string, c: string) => sep + c.toUpperCase()) : name;
    return pretty.slice(0, 40).trim();
  }
  return null;
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Reads a receipt from recognized text. */
export function parseReceipt(lines: OcrLine[]): ParsedReceipt {
  const rows = toRows(lines);
  const totals: number[] = [];
  const subtotals: number[] = [];
  const taxes: number[] = [];
  const tips: number[] = [];
  const items: ReceiptItem[] = [];
  let pastItems = false;

  for (const row of rows) {
    const cents = parseAmount(row);
    if (cents === null || cents === 0) continue;
    const label = labelOf(row);
    if (!/[A-Za-zÀ-ÿ]/.test(label)) continue;
    const kind = kindOf(label, cents);
    if (kind === 'subtotal') subtotals.push(cents);
    else if (kind === 'tax') taxes.push(cents);
    else if (kind === 'tip') tips.push(cents);
    else if (kind === 'total') totals.push(cents);
    if (kind !== 'item' && kind !== 'discount') pastItems = true;
    if (kind === 'item' && !pastItems && items.length < MAX_ITEMS) items.push({ label: cleanItemLabel(label), cents });
  }

  const subtotalCents = subtotals.length ? subtotals[subtotals.length - 1] : null;
  const taxCents = taxes.length ? sum(taxes) : null;
  const tipCents = tips.length ? sum(tips) : null;
  const extras = (taxCents ?? 0) + (tipCents ?? 0);
  const itemsCents = sum(items.map((i) => i.cents));
  const merchant = merchantOf(rows);

  let totalCents: number | null = null;
  let source: ParsedReceipt['source'] = null;
  const printed = totals.filter((t) => t > 0);
  if (printed.length) {
    totalCents = Math.max(...printed);
    source = 'total';
  } else if (subtotalCents !== null && subtotalCents > 0) {
    totalCents = subtotalCents + extras;
    source = 'parts';
  } else if (items.length) {
    totalCents = itemsCents + extras;
    source = 'items';
  }

  const checked =
    source === 'total' &&
    totalCents !== null &&
    ((subtotalCents !== null && subtotalCents + extras === totalCents) || (items.length > 0 && (itemsCents + extras === totalCents || itemsCents === totalCents)));

  return { totalCents, subtotalCents, taxCents, tipCents, items, merchant, source, checked };
}

/** One line under the total that says how sure the reading is. */
export function receiptNote(r: ParsedReceipt): { tone: 'good' | 'check' | 'none'; text: string } {
  if (r.totalCents === null) return { tone: 'none', text: 'No prices found. Try again with the whole receipt flat in the frame, or type the amount.' };
  const extras = [r.taxCents !== null ? 'tax' : null, r.tipCents !== null ? 'tip' : null].filter(Boolean).join(' + ');
  if (r.checked) {
    const add = (r.taxCents ?? 0) + (r.tipCents ?? 0);
    const items = sum(r.items.map((i) => i.cents));
    const parts = r.subtotalCents !== null && r.subtotalCents + add === r.totalCents ? ['subtotal', extras] : items + add === r.totalCents ? ['the items', extras] : ['the items'];
    return { tone: 'good', text: `Adds up: ${parts.filter(Boolean).join(' + ')} = total` };
  }
  if (r.source === 'parts') return { tone: 'check', text: `No total printed, so this is subtotal${extras ? ` + ${extras}` : ''}. Check it.` };
  if (r.source === 'items') return { tone: 'check', text: `No total printed, so this adds up the items${extras ? ` + ${extras}` : ''}. Check it.` };
  return { tone: 'check', text: 'Read from the TOTAL line. Check it against the receipt.' };
}
