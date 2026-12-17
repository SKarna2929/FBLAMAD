import Constants from 'expo-constants';

/** OAuth client ids for "Continue with Google" (empty until Google sign-in is set up). */
const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

export const googleClientIds = {
  expoClientId: extra.googleExpoClientId,
  androidClientId: extra.googleAndroidClientId,
  webClientId: extra.googleWebClientId,
};
