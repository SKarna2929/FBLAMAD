import { OcrLine, parseAmount, parseReceipt, receiptNote } from '@/logic/receipt';

/**
 * Builds OCR lines the way on-device text recognition returns them for a receipt: the name on the left
 * and the price on the right come back as separate lines, a little out of level with each other.
 * Each row is [left text] or [left text, right text]; `skew` nudges right-hand text down per row.
 */
function receipt(rows: string[][], skew = 0): OcrLine[] {
  const out: OcrLine[] = [];
  rows.forEach((row, i) => {
    const top = 40 + i * 34;
    if (row[0]) out.push({ text: row[0], left: 20, top, right: 20 + row[0].length * 9, bottom: top + 22 });
    if (row[1]) out.push({ text: row[1], left: 300, top: top + skew, right: 360, bottom: top + skew + 22 });
  });
  // Recognition returns blocks in no particular order.
  return out.reverse();
}

describe('parseAmount', () => {
  test.each([
    ['12.00', 1200],
    ['$47.80', 4780],
    ['$ 1,234.56', 123456],
    ['12,50', 1250],
    ['€ 9,90', 990],
    ['1.234,56', 123456],
    ['TOTAL USD 18.00', 1800],
    ['Total: 18.00', 1800],
    ['-2.00', -200],
    ['2.00-', -200],
    ['Qty 2 100.00', 10000],
  ])('reads %s as %i cents', (text, cents) => {
    expect(parseAmount(text)).toBe(cents);
  });

  test.each([['12/14/2026 19:32'], ['14.12.2026'], ['Tel 555-0123'], ['TAX 8.25%'], ['Table 12'], ['Order #4471'], ['']])('finds no price in %s', (text) => {
    expect(parseAmount(text)).toBeNull();
  });

  test('takes the right-most price on a row', () => {
    expect(parseAmount('2 @ 3.00 6.00')).toBe(600);
  });
});

describe('parseReceipt', () => {
  const restaurant = receipt([
    ['TRATTORIA DA ENZO'],
    ['Via dei Vascellari 29, Roma'],
    ['Tel 06 581 2260'],
    ['12/26/2026 20:14'],
    ['Pizza Margherita', '12.00'],
    ['Cacio e Pepe', '14.50'],
    ['2 x Sparkling water', '6.00'],
    ['Tiramisu', '9.00'],
    ['SUBTOTAL', '41.50'],
    ['TAX 8.25%', '3.42'],
    ['TOTAL', '44.92'],
    ['VISA **** 4471', '44.92'],
    ['THANK YOU!'],
  ]);

  test('finds the exact total', () => {
    expect(parseReceipt(restaurant).totalCents).toBe(4492);
  });

  test('confirms the total because subtotal and tax add up to it', () => {
    const r = parseReceipt(restaurant);
    expect(r.subtotalCents).toBe(4150);
    expect(r.taxCents).toBe(342);
    expect(r.checked).toBe(true);
    expect(r.source).toBe('total');
  });

  test('lists the items in order, with quantities kept readable', () => {
    expect(parseReceipt(restaurant).items).toEqual([
      { label: 'Pizza Margherita', cents: 1200 },
      { label: 'Cacio e Pepe', cents: 1450 },
      { label: 'Sparkling water ×2', cents: 600 },
      { label: 'Tiramisu', cents: 900 },
    ]);
  });

  test('names the place from the top line, skipping address, phone and date', () => {
    expect(parseReceipt(restaurant).merchant).toBe('Trattoria Da Enzo');
  });

  test('pairs names and prices even when the photo is a little tilted', () => {
    const tilted = receipt(
      [
        ['CAFE LUNA'],
        ['Latte', '4.50'],
        ['Croissant', '3.25'],
        ['TOTAL', '7.75'],
      ],
      9,
    );
    const r = parseReceipt(tilted);
    expect(r.totalCents).toBe(775);
    expect(r.items).toEqual([
      { label: 'Latte', cents: 450 },
      { label: 'Croissant', cents: 325 },
    ]);
  });

  test('ignores cash handed over and change given back', () => {
    const r = parseReceipt(receipt([['MINI MART'], ['Water', '2.45'], ['Chips', '3.10'], ['TOTAL', '5.55'], ['CASH', '10.00'], ['CHANGE', '4.45']]));
    expect(r.totalCents).toBe(555);
    expect(r.items).toHaveLength(2);
  });

  test('uses the total after the tip when the receipt has both', () => {
    const r = parseReceipt(
      receipt([['THE NOODLE BAR'], ['Ramen', '18.00'], ['Gyoza', '8.00'], ['Subtotal', '26.00'], ['Tax', '2.15'], ['Total', '28.15'], ['Tip', '5.00'], ['Total', '33.15']]),
    );
    expect(r.totalCents).toBe(3315);
    expect(r.tipCents).toBe(500);
    expect(r.checked).toBe(true);
  });

  test('does not mistake "total savings" or an item count for the total', () => {
    const r = parseReceipt(receipt([['GROCER'], ['Apples', '4.00'], ['Coupon', '-1.00'], ['TOTAL SAVINGS', '1.00'], ['Total items 1'], ['BALANCE DUE', '3.00']]));
    expect(r.totalCents).toBe(300);
    expect(r.items).toEqual([{ label: 'Apples', cents: 400 }]);
  });

  test('reads a total written as "Amount due" with tax included', () => {
    expect(parseReceipt(receipt([['BAKERY'], ['Bread', '5.00'], ['AMOUNT DUE (incl. VAT)', '5.00']])).totalCents).toBe(500);
  });

  test('reads OCR that turned the O in TOTAL into a zero', () => {
    expect(parseReceipt(receipt([['KIOSK'], ['Gum', '1.20'], ['T0TAL', '1.20']])).totalCents).toBe(120);
  });

  test('adds subtotal, tax and tip when there is no total line', () => {
    const r = parseReceipt(receipt([['TAQUERIA'], ['Tacos', '9.00'], ['Subtotal', '9.00'], ['Tax', '0.74']]));
    expect(r.totalCents).toBe(974);
    expect(r.source).toBe('parts');
    expect(r.checked).toBe(false);
  });

  test('falls back to the sum of the items when nothing else is printed', () => {
    const r = parseReceipt(receipt([['MARKET STALL'], ['Figs', '3.00'], ['Honey', '7.50']]));
    expect(r.totalCents).toBe(1050);
    expect(r.source).toBe('items');
  });

  test('handles comma decimals on a European receipt', () => {
    const r = parseReceipt(receipt([['GELATERIA'], ['Coppa grande', '6,50'], ['Acqua', '1,50'], ['TOTALE', '8,00'], ['IVA 10%', '0,73']]));
    expect(r.totalCents).toBe(800);
    expect(r.taxCents).toBe(73);
  });

  test('finds nothing in a photo with no prices', () => {
    const r = parseReceipt(receipt([['Hello'], ['This is not a receipt']]));
    expect(r.totalCents).toBeNull();
    expect(r.items).toEqual([]);
    expect(r.source).toBeNull();
  });

  test('finds nothing in an empty photo', () => {
    expect(parseReceipt([]).totalCents).toBeNull();
  });
});

describe('receiptNote', () => {
  const base = { subtotalCents: null, taxCents: null, tipCents: null, items: [], merchant: null };
  test('says the total adds up when the parts match it', () => {
    expect(receiptNote({ ...base, totalCents: 4492, subtotalCents: 4150, taxCents: 342, source: 'total', checked: true })).toEqual({ tone: 'good', text: 'Adds up: subtotal + tax = total' });
    expect(receiptNote({ ...base, totalCents: 3315, subtotalCents: 2600, taxCents: 215, tipCents: 500, source: 'total', checked: true })).toEqual({ tone: 'good', text: 'Adds up: subtotal + tax + tip = total' });
    expect(receiptNote({ ...base, totalCents: 775, items: [{ label: 'Latte', cents: 775 }], source: 'total', checked: true })).toEqual({ tone: 'good', text: 'Adds up: the items = total' });
  });
  test('asks for a check when the total could not be confirmed', () => {
    expect(receiptNote({ ...base, totalCents: 120, source: 'total', checked: false }).tone).toBe('check');
    expect(receiptNote({ ...base, totalCents: 974, subtotalCents: 900, taxCents: 74, source: 'parts', checked: false })).toEqual({ tone: 'check', text: 'No total printed, so this is subtotal + tax. Check it.' });
    expect(receiptNote({ ...base, totalCents: 1050, source: 'items', checked: false })).toEqual({ tone: 'check', text: 'No total printed, so this adds up the items. Check it.' });
  });
  test('explains when nothing was found', () => {
    expect(receiptNote({ ...base, totalCents: null, source: null, checked: false }).tone).toBe('none');
  });
});

test('receiptNote does not count tax twice when the item prices already include it', () => {
  const r = parseReceipt(receipt([['GELATERIA'], ['Coppa grande', '6,50'], ['Acqua', '1,50'], ['TOTALE', '8,00'], ['IVA 10%', '0,73']]));
  expect(receiptNote(r)).toEqual({ tone: 'good', text: 'Adds up: the items = total' });
});
