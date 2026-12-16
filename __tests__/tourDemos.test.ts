import { DEMO_IDS } from '@/components/tour/demos/ids';

test('there are 28 mini-demos, each with its own id', () => {
  expect(DEMO_IDS).toHaveLength(28);
  expect(new Set(DEMO_IDS).size).toBe(DEMO_IDS.length);
});
