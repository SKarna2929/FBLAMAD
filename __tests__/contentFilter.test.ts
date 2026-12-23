import { isObjectionable } from '@/logic/contentFilter';
import { parseProfile } from '@/logic/profile';
import { Validator } from '@/services/validator';

test.each(['fuck this', 'You FUCKING idiot', 'sh1t', 'f.u.c.k you', 'f u c k', 'fuuuuck', 'what a b!tch', 'fück', 'fu\u200Bck', 'kys', 'go kill yourself', 'asshole!', 'a$$hole'])('stops %j', (t) => {
  expect(isObjectionable(t)).toBe(true);
});

test.each(['Meet in Scunthorpe', 'Essex and Sussex', 'cocktails at 7', 'Dick and Fanny', 'grape juice', 'class assessment', 'Shiitake ramen', 'spicy noodles', 'the Raptors game', 'Gate B12 at 14:05!', 'a b c d', '寿司 🍣', '', null])('allows %j', (t) => {
  expect(isObjectionable(t)).toBe(false);
});

test('every form that others can read uses it', () => {
  const bad = 'fuck';
  for (const r of [Validator.message(bad), Validator.displayName(bad), Validator.shortText(bad), Validator.longText(bad), Validator.tripName(bad), Validator.clean(bad)]) expect(r).toMatch(/aren’t allowed/);
  expect(Validator.message('See you at the gate')).toBeNull();
});

test('an offensive name arriving from the server is not shown', () => {
  expect(parseProfile({ avatar: {}, displayName: 'Fuck' }, 'u')?.displayName).toBe('Traveler');
});
