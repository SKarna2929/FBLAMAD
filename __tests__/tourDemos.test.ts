import { DEMO_IDS } from '@/components/tour/demos/ids';

test('there are 27 mini-demos, each with its own id', () => {
  expect(DEMO_IDS).toHaveLength(27);
  expect(new Set(DEMO_IDS).size).toBe(DEMO_IDS.length);
});
