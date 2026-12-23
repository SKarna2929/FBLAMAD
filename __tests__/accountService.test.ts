import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { DocStore } from '@/data/docStore';
import { paths } from '@/data/paths';
import * as session from '@/data/session';
import { deleteAccount } from '@/services/accountService';
import { authService } from '@/services/authService';
import { budgetCapService } from '@/services/budgetCapService';
import { blockPerson, isBlocked, reportContent, unblockPerson } from '@/services/safetyService';
import { useCardStore } from '@/stores/cardStore';
import { useHomeStore } from '@/stores/homeStore';
import { trip } from './factories';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return { getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null), setItemAsync: jest.fn(async (k: string, v: string) => void m.set(k, v)), deleteItemAsync: jest.fn(async (k: string) => void m.delete(k)) };
});
const mockDeleted: string[] = [];
jest.mock('expo-file-system', () => ({
  File: function (mockUri: string) {
    return { delete: () => void mockDeleted.push(mockUri) };
  },
}));
jest.mock('expo-image', () => ({ Image: { clearDiskCache: jest.fn(async () => true), clearMemoryCache: jest.fn(async () => true) } }));
jest.mock('@/services/me', () => ({ ...jest.requireActual('@/services/me'), me: () => ({ uid: 'a', displayName: 'Ann' }) }));
jest.mock('@/services/authService', () => ({ authService: { mode: 'supabase', deleteAccount: jest.fn(), signOut: jest.fn() }, authMode: 'supabase' }));
jest.mock('@/data/session', () => ({ getStore: jest.fn(), getSync: jest.fn(), destroySession: jest.fn(), flushToDisk: jest.fn(), useDataStore: { getState: jest.fn(() => ({ online: true })) } }));

const auth = authService as unknown as { mode: string; deleteAccount: jest.Mock; signOut: jest.Mock };
const s = session as unknown as Record<'getStore' | 'getSync' | 'destroySession' | 'flushToDisk', jest.Mock> & { useDataStore: { getState: jest.Mock } };
let store: DocStore;
let calls: string[];
const sync = { stop: jest.fn(() => calls.push('stop')), start: jest.fn(() => calls.push('start')) };

beforeEach(async () => {
  calls = [];
  mockDeleted.length = 0;
  await AsyncStorage.clear();
  store = new DocStore();
  store.set(paths.trip('t'), trip({ id: 't', organizerUid: 'a', memberUids: ['a', 'b'] }));
  store.set('trips/t/posts/p1', { id: 'p1', authorUid: 'a', updatedAt: 1 } as never);
  store.set('local/photos/p1', { id: 'p1', uri: 'file:///cache/p1.jpg', updatedAt: 1 } as never);
  s.getStore.mockReturnValue(store);
  s.useDataStore.getState.mockReturnValue({ online: true });
  s.destroySession.mockReset().mockImplementation(async () => void calls.push('wipe'));
  auth.mode = 'supabase';
  s.getSync.mockReturnValue(sync);
  auth.deleteAccount.mockReset().mockImplementation(async () => void calls.push('server'));
  auth.signOut.mockReset().mockImplementation(async () => void calls.push('signOut'));
  await AsyncStorage.setItem('twg_needs_token_a_t', 'anon-1');
  await AsyncStorage.setItem('twg_needs_token_b_t', 'anon-2');
  await AsyncStorage.setItem('twg_profile_v1_a', '{}');
  await SecureStore.setItemAsync('needs.a', '{}');
  await budgetCapService.set('a', { tripId: 'left-long-ago', dailyCapCents: 5000, publishedEpoch: 1, updatedAt: 1 });
});

test('online: stops syncing, deletes on the server, wipes the phone, then signs out', async () => {
  await deleteAccount();
  expect(calls).toEqual(['stop', 'server', 'wipe', 'signOut']);
  expect(auth.deleteAccount).toHaveBeenCalledWith(['anon-1']);
  expect(await AsyncStorage.getItem('twg_needs_token_a_t')).toBeNull();
  expect(await AsyncStorage.getItem('twg_profile_v1_a')).toBeNull();
  expect(await AsyncStorage.getItem('twg_needs_token_b_t')).toBe('anon-2'); // someone else on this phone
  expect(await SecureStore.getItemAsync('needs.a')).toBeNull();
  expect(await budgetCapService.get('a', 'left-long-ago')).toBeNull();
  expect(mockDeleted).toEqual(['file:///cache/p1.jpg']);
});

test('forgets what I looked at on Home and my frozen cards, but not anyone else’s on this phone', async () => {
  for (const who of ['a', 'b']) {
    useHomeStore.getState().markStoriesSeen(who, ['p1']);
    useHomeStore.getState().markActivitySeen(who, 5);
    useCardStore.getState().setFrozen(who, 't', true);
  }
  await deleteAccount();
  expect(useHomeStore.getState()).toMatchObject({ seenStories: { b: ['p1'] }, activitySeenAt: { b: 5 } });
  expect(useCardStore.getState().frozen).toEqual(['b:t']);
  expect(await AsyncStorage.getItem('twg_home_v1')).not.toContain('"a"');
  expect(await AsyncStorage.getItem('twg_cards_v1')).not.toContain('a:t');
});

test('if the server refuses, nothing is removed and syncing resumes', async () => {
  auth.deleteAccount.mockRejectedValue(new Error('network'));
  await expect(deleteAccount()).rejects.toThrow(/wasn’t deleted/);
  expect(calls).toEqual(['stop', 'start']);
  expect(await AsyncStorage.getItem('twg_profile_v1_a')).toBe('{}');
  expect(mockDeleted).toEqual([]);
});

test('offline: says so and touches nothing', async () => {
  s.useDataStore.getState.mockReturnValue({ online: false });
  await expect(deleteAccount()).rejects.toThrow(/internet/);
  expect(calls).toEqual([]);
});

test('still signs out when clearing the phone fails', async () => {
  s.destroySession.mockRejectedValue(new Error('disk'));
  await deleteAccount();
  expect(auth.signOut).toHaveBeenCalled();
});

test('demo: cleans the shared trips instead of wiping other travelers’ data', async () => {
  auth.mode = 'demo';
  s.getSync.mockReturnValue(null);
  await deleteAccount();
  expect(s.destroySession).not.toHaveBeenCalled();
  expect(store.paths()).toEqual(['trips/t']);
  expect(store.get('trips/t')).toMatchObject({ organizerUid: 'b', memberUids: ['b'] });
  expect(calls).toEqual(['server', 'signOut']);
});

test('blocking and demo reports', async () => {
  auth.mode = 'demo';
  blockPerson('b', 'Bo');
  expect(store.get(paths.block('a', 'b'))).toMatchObject({ id: 'b', displayName: 'Bo' });
  expect(isBlocked('b')).toBe(true);
  unblockPerson('b');
  expect(isBlocked('b')).toBe(false);
  expect(store.get(paths.block('a', 'b'))).toBeUndefined();
  expect(() => blockPerson('a', 'Me')).toThrow(/yourself/);
  const target = { tripId: 't', coll: 'messages' as const, id: 'm1', authorUid: 'b' };
  await reportContent(target, 'spam', 'x');
  expect(store.get('local/reports/a_m1')).toMatchObject({ contentId: 'm1', reason: 'spam' });
  await expect(reportContent({ ...target, authorUid: 'a' }, 'spam')).rejects.toThrow(/yourself/);
});
