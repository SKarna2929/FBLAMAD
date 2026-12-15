import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  // @ts-ignore — getReactNativePersistence is exported from the React Native build of firebase/auth
  getReactNativePersistence,
  Auth,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFirestore, Firestore } from 'firebase/firestore';

/**
 * Firebase bootstrap.
 *
 * SECURITY: config values are read from app.json's `expo.extra` block,
 *           NOT hard-coded here. In production the real values live in
 *           a gitignored copy of app.json (see .gitignore).
 *
 * While app.json still holds the *_PLACEHOLDER values the app runs in Demo mode
 * (accounts and profiles stay on the device) and Firebase is never initialized.
 */

interface FirebaseExtra {
  firebaseApiKey: string;
  firebaseAuthDomain: string;
  firebaseProjectId: string;
  firebaseStorageBucket: string;
  firebaseMessagingSenderId: string;
  firebaseAppId: string;
  googleExpoClientId?: string;
  googleAndroidClientId?: string;
  googleWebClientId?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as FirebaseExtra;

const firebaseConfig = {
  apiKey: extra.firebaseApiKey,
  authDomain: extra.firebaseAuthDomain,
  projectId: extra.firebaseProjectId,
  storageBucket: extra.firebaseStorageBucket,
  messagingSenderId: extra.firebaseMessagingSenderId,
  appId: extra.firebaseAppId,
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(
  (v) => typeof v === 'string' && v.length > 0 && !v.includes('PLACEHOLDER'),
);

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let services: FirebaseServices | null = null;

export function getFirebase(): FirebaseServices {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured — the app is running in Demo mode.');
  }
  if (services) return services;

  if (getApps().length === 0) {
    const app = initializeApp(firebaseConfig);
    // AsyncStorage persistence keeps the user signed in across app restarts.
    const auth =
      Platform.OS === 'web'
        ? getAuth(app)
        : initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    services = { app, auth, db: getFirestore(app) };
  } else {
    const app = getApps()[0];
    services = { app, auth: getAuth(app), db: getFirestore(app) };
  }
  return services;
}

export const googleClientIds = {
  expoClientId: extra.googleExpoClientId,
  androidClientId: extra.googleAndroidClientId,
  webClientId: extra.googleWebClientId,
};
