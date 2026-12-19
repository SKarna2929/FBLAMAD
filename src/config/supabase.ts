import 'react-native-url-polyfill/auto';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

import { secureSessionStorage } from '@/services/secureSessionStorage';
import { isSupabaseConfiguredFor, SupabaseExtra } from './supabaseKeys';

/**
 * Supabase bootstrap. The project URL and its publishable key live in app.json `expo.extra`
 * (`supabaseUrl`, `supabaseKey`). That key is public by design: what a signed-in person can read
 * or change is decided by row level security in the database (supabase/migrations), not by the key.
 * A secret / service-role key is refused (see supabaseKeys.ts).
 *
 * Without valid settings, or with EXPO_PUBLIC_FORCE_DEMO=1, the app runs in Demo mode: accounts
 * and trips stay on the device and nothing touches the network (the venue backup plan).
 */
const extra = (Constants.expoConfig?.extra ?? {}) as SupabaseExtra;

export const isSupabaseConfigured = isSupabaseConfiguredFor(extra, process.env.EXPO_PUBLIC_FORCE_DEMO);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured — the app is in Demo mode.');
  if (client) return client;
  client = createClient(String(extra.supabaseUrl), String(extra.supabaseKey), {
    auth: {
      // Phones: the OS-encrypted Keychain / Keystore. Web preview: the browser's own storage.
      storage: Platform.OS === 'web' ? globalThis.localStorage : secureSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  if (Platform.OS !== 'web') {
    // Refresh the sign-in only while the app is open (Supabase's recommended pattern for apps).
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void client?.auth.startAutoRefresh();
      else void client?.auth.stopAutoRefresh();
    });
  }
  return client;
}
