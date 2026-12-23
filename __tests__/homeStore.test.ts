import AsyncStorage from '@react-native-async-storage/async-storage';

import { useHomeStore } from '../src/stores/homeStore';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const reset = () => useHomeStore.setState({ seenStories: {}, activitySeenAt: {} });

beforeEach(async () => {
  await AsyncStorage.clear();
  reset();
});

test('seen stories and the bell are remembered per account', async () => {
  useHomeStore.getState().markStoriesSeen('a', ['p1', 'p2']);
  useHomeStore.getState().markStoriesSeen('a', ['p2', 'p3']);
  useHomeStore.getState().markActivitySeen('a', 50);
  reset();
  await useHomeStore.getState().hydrate();
  expect(useHomeStore.getState().seenStories).toEqual({ a: ['p1', 'p2', 'p3'] });
  expect(useHomeStore.getState().activitySeenAt).toEqual({ a: 50 });
  expect(useHomeStore.getState().seenStories.b).toBeUndefined();
});

test('marking what is already seen changes nothing, and the bell never goes back', () => {
  useHomeStore.getState().markStoriesSeen('a', ['p1']);
  const before = useHomeStore.getState().seenStories;
  useHomeStore.getState().markStoriesSeen('a', ['p1']);
  expect(useHomeStore.getState().seenStories).toBe(before);
  useHomeStore.getState().markActivitySeen('a', 50);
  useHomeStore.getState().markActivitySeen('a', 20);
  expect(useHomeStore.getState().activitySeenAt.a).toBe(50);
});

test('keeps the newest 400 and survives broken storage', async () => {
  useHomeStore.getState().markStoriesSeen('a', Array.from({ length: 450 }, (_, i) => `p${i}`));
  expect(useHomeStore.getState().seenStories.a).toHaveLength(400);
  expect(useHomeStore.getState().seenStories.a[399]).toBe('p449');
  for (const bad of ['nope', 'null', '{"seenStories":{"a":5},"activitySeenAt":{"a":"x"}}']) {
    await AsyncStorage.setItem('twg_home_v1', bad);
    await useHomeStore.getState().hydrate();
    expect(useHomeStore.getState()).toMatchObject({ seenStories: {}, activitySeenAt: {} });
  }
});
