/**
 * Every new user is greeted in the light palette: on a fresh install, and also when a new account
 * is created on a phone where someone earlier switched to Dark.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

// jest.mock calls are hoisted above the imports, and their factories can't use `import`.
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/services/authService', () => {
  class AuthError extends Error {}
  const user = { uid: 'u1', email: 'new@example.test', displayName: 'New' };
  return {
    AuthError,
    authMode: 'local',
    authService: {
      mode: 'local',
      signUpEmail: jest.fn(async () => user),
      signInEmail: jest.fn(async () => user),
      signOut: jest.fn(async () => undefined),
    },
  };
});

beforeEach(async () => {
  await AsyncStorage.clear();
  useSettingsStore.setState({ appearance: 'light', hydrated: false });
});

describe('new users start in light mode', () => {
  test('a fresh install opens in light, whatever the phone is set to', async () => {
    await useSettingsStore.getState().hydrate();
    expect(useSettingsStore.getState().appearance).toBe('light');
  });

  test('a new account on a phone left on Dark is greeted in light', async () => {
    useSettingsStore.getState().setAppearance('dark');
    await useAuthStore.getState().signUp('new@example.test', 'not-a-real-pass', 'New');
    expect(useSettingsStore.getState().appearance).toBe('light');
    // …and it sticks after the app restarts.
    useSettingsStore.setState({ appearance: 'dark' });
    await useSettingsStore.getState().hydrate();
    expect(useSettingsStore.getState().appearance).toBe('light');
  });

  test('a returning user signing in keeps the palette they chose', async () => {
    useSettingsStore.getState().setAppearance('dark');
    await useAuthStore.getState().signIn('new@example.test', 'not-a-real-pass');
    expect(useSettingsStore.getState().appearance).toBe('dark');
  });
});
