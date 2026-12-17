/** @jest-environment node */
import fs from 'fs';
import path from 'path';

import { features } from '@/config/features';
import { bookingProvider } from '@/services/booking/active';

/** The shipped app shows only real data: no sample trips, no made-up prices. */
const root = path.join(__dirname, '..');
function filesUnder(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? filesUnder(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}
const src = filesUnder(path.join(root, 'src')).map((f) => ({ f: path.relative(root, f), text: fs.readFileSync(f, 'utf8') }));

test('flights and stays stay hidden while their results would be made up', () => {
  expect(features.booking && bookingProvider.sample).toBe(false);
});

test('when booking is off, no screen links into it', () => {
  if (features.booking) return;
  const links = src.filter(({ text }) => /navigate\('Book'/.test(text) && !/features\.booking/.test(text));
  expect(links.map((l) => l.f)).toEqual([]);
});

test('there are no sample trips anywhere in the app', () => {
  const hits = src.filter(({ text }) => /demoService|demo\/seed|loadSampleTrips|sample trips/i.test(text));
  expect(hits.map((h) => h.f)).toEqual([]);
});
