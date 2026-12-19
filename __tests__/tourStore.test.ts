import { tourPrefs } from '@/services/tourPrefs';
import { canStart, useTourStore } from '@/stores/tourStore';

// No native AsyncStorage under Jest (babel-jest hoists this above the imports); the store's own adapter is swapped below.
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const mem = new Map<string, string>();
tourPrefs.setStorage({
  getItem: async (k) => mem.get(k) ?? null,
  setItem: async (k, v) => {
    mem.set(k, v);
  },
});

const store = () => useTourStore.getState();
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  mem.clear();
  await store().hydrate(null);
});

describe('the intro tour', () => {
  test('runs after a sign-up and is remembered for that account', async () => {
    await store().hydrate('u1');
    store().queueIntro();
    expect(store().start('intro')).toBe(true);
    store().finish();
    await flush();
    const saved = JSON.parse(mem.get('tour_v1:u1')!);
    expect(saved.introDone).toBe(true);
    expect(saved.seen).toContain('intro');
  });

  test('sign-up queues the intro before the new account has loaded', async () => {
    store().queueIntro('new');
    await store().hydrate('new');
    expect(store().start('intro')).toBe(true);
  });

  test('never runs after a plain log-in', async () => {
    await store().hydrate('u2');
    expect(store().start('intro')).toBe(false);
  });

  test('switching account clears what was running and pending', async () => {
    await store().hydrate('u1');
    store().queueIntro();
    store().start('intro');
    await store().hydrate('u2');
    expect(store().active).toBeNull();
    expect(store().introPending).toBe(false);
  });
});

describe('screen tips', () => {
  beforeEach(async () => {
    await store().hydrate('u1');
  });

  test('only one set runs at a time', () => {
    expect(store().start('trips')).toBe(true);
    expect(store().start('budget')).toBe(false);
  });

  test('a sheet or modal holds tips back until it closes', () => {
    const unblock = store().block();
    expect(canStart(store())).toBe(false);
    expect(store().start('trips')).toBe(false);
    unblock();
    expect(store().start('trips')).toBe(true);
  });

  test('a finished set does not run again', () => {
    store().start('trips');
    store().finish();
    expect(store().start('trips')).toBe(false);
  });

  test('skip all stops every set; show all again brings them back but not the intro', () => {
    store().start('trips');
    store().skipAll();
    expect(store().active).toBeNull();
    expect(store().start('budget')).toBe(false);
    store().showAllAgain();
    expect(store().start('budget')).toBe(true);
    store().skip();
    expect(store().start('intro')).toBe(false);
    store().replayIntro();
    expect(store().start('intro')).toBe(true);
  });

  test('next past the last step finishes; back at the first step stays put', () => {
    store().start('trips');
    store().back();
    expect(store().active?.index).toBe(0);
    store().next(2);
    expect(store().active?.index).toBe(1);
    store().next(2);
    expect(store().active).toBeNull();
    expect(store().start('trips')).toBe(false);
  });
});

describe('leaving a screen mid-tips', () => {
  test('stops that screen’s tips without marking them seen, so they play next visit', async () => {
    await store().hydrate('u3');
    expect(store().start('budget')).toBe(true);
    store().interrupt('budget');
    expect(store().active).toBeNull();
    expect(store().start('budget')).toBe(true);
  });

  test('leaves another screen’s running tips alone', async () => {
    await store().hydrate('u4');
    store().start('feed');
    store().interrupt('budget');
    expect(store().active?.setId).toBe('feed');
  });
});
