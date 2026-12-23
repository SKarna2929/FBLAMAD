import AsyncStorage from '@react-native-async-storage/async-storage';

import { useCardStore } from '@/stores/cardStore';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const store = () => useCardStore.getState();
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  await AsyncStorage.clear();
  await store().hydrate();
});

test('a new phone: nothing frozen, amounts showing, alerts on', () => {
  expect(store().isFrozen('u1', 't1')).toBe(false);
  expect(store().hideAmounts).toBe(false);
  expect(store().limitAlerts).toBe(true);
});

test('freezing is per traveler and per trip', () => {
  store().setFrozen('u1', 't1', true);
  expect(store().isFrozen('u1', 't1')).toBe(true);
  expect(store().isFrozen('u1', 't2')).toBe(false);
  expect(store().isFrozen('u2', 't1')).toBe(false);
  store().setFrozen('u1', 't1', false);
  expect(store().isFrozen('u1', 't1')).toBe(false);
});

test('choices survive a restart', async () => {
  store().setFrozen('u1', 't1', true);
  store().setHideAmounts(true);
  store().setLimitAlerts(false);
  await flush();
  useCardStore.setState({ frozen: [], hideAmounts: false, limitAlerts: true });
  await store().hydrate();
  expect(store().isFrozen('u1', 't1')).toBe(true);
  expect(store().hideAmounts).toBe(true);
  expect(store().limitAlerts).toBe(false);
});

test('a damaged record falls back to the defaults', async () => {
  for (const bad of ['{nope', '{"frozen":{"a":1},"hideAmounts":"yes"}', 'null']) {
    await AsyncStorage.setItem('twg_cards_v1', bad);
    await store().hydrate();
    expect(store().isFrozen('u1', 't1')).toBe(false);
    expect(store().hideAmounts).toBe(false);
    expect(store().limitAlerts).toBe(true);
  }
});
