import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithCredential,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  updateProfile,
  onAuthStateChanged,
  User as FbUser,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';

import { getFirebase, isFirebaseConfigured } from '@/config/firebase';
import { AppUser } from '@/models';
import { AuthError } from './authError';
import { LocalAuthService } from './localAuthService';

export { AuthError };

export type AuthMode = 'firebase' | 'demo';

/**
 * Strategy interface: the stores talk to this, never to Firebase directly. The Firebase
 * implementation is used when app.json has real keys; otherwise the on-device Demo
 * implementation keeps the whole sign-up journey working offline (venue Wi-Fi safe).
 */
export interface AuthBackend {
  readonly mode: AuthMode;
  onAuthChange(cb: (user: AppUser | null) => void): () => void;
  signUpEmail(email: string, password: string, displayName: string): Promise<AppUser>;
  signInEmail(email: string, password: string): Promise<AppUser>;
  signInWithGoogleIdToken(idToken: string): Promise<AppUser>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
}

/**
 * Thin wrapper around Firebase Auth + Firestore user profile.
 *
 * SECURITY:
 *   - No credentials in source. Firebase config lives in app.json extras (git-ignored copy).
 *   - Passwords are never logged. Firebase errors are mapped to friendly strings
 *     (`friendlyError`) so technical messages aren't leaked to end users.
 *   - A `/users/{uid}` profile doc is upserted on every sign-in so Firestore rules
 *     can look up display names without exposing other users' emails.
 */
export class FirebaseAuthService implements AuthBackend {
  readonly mode = 'firebase' as const;

  onAuthChange(cb: (user: AppUser | null) => void): () => void {
    return onAuthStateChanged(getFirebase().auth, (u) => cb(mapUser(u)));
  }

  async signUpEmail(email: string, password: string, displayName: string): Promise<AppUser> {
    try {
      const cred = await createUserWithEmailAndPassword(getFirebase().auth, email.trim(), password);
      await updateProfile(cred.user, { displayName });
      await upsertProfile(cred.user, displayName);
      return { ...mapUser(cred.user)!, displayName };
    } catch (e) {
      throw new AuthError(friendlyError(e));
    }
  }

  async signInEmail(email: string, password: string): Promise<AppUser> {
    try {
      const cred = await signInWithEmailAndPassword(getFirebase().auth, email.trim(), password);
      await upsertProfile(cred.user);
      return mapUser(cred.user)!;
    } catch (e) {
      throw new AuthError(friendlyError(e));
    }
  }

  /**
   * Exchanges a Google OAuth id token (obtained via expo-auth-session on the login
   * screen) for a Firebase credential. Keeping this split lets the UI layer own
   * the OAuth dance while the service owns the Firebase handoff.
   */
  async signInWithGoogleIdToken(idToken: string): Promise<AppUser> {
    try {
      const credential = GoogleAuthProvider.credential(idToken);
      const result = await signInWithCredential(getFirebase().auth, credential);
      await upsertProfile(result.user);
      return mapUser(result.user)!;
    } catch (e) {
      throw new AuthError(friendlyError(e));
    }
  }

  async sendPasswordReset(email: string): Promise<void> {
    try {
      await sendPasswordResetEmail(getFirebase().auth, email.trim());
    } catch (e) {
      throw new AuthError(friendlyError(e));
    }
  }

  async signOut(): Promise<void> {
    await fbSignOut(getFirebase().auth);
  }
}

function mapUser(u: FbUser | null): AppUser | null {
  if (!u) return null;
  return {
    uid: u.uid,
    email: u.email ?? '',
    displayName: u.displayName ?? (u.email?.split('@')[0] ?? 'Traveler'),
    photoUrl: u.photoURL,
  };
}

async function upsertProfile(u: FbUser, displayNameOverride?: string): Promise<void> {
  const name = displayNameOverride ?? u.displayName ?? u.email?.split('@')[0] ?? 'Traveler';
  await setDoc(
    doc(getFirebase().db, 'users', u.uid),
    {
      uid: u.uid,
      displayName: name,
      photoUrl: u.photoURL,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

function friendlyError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':             return 'That email address looks invalid.';
    case 'auth/user-disabled':             return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':        return 'Email or password is incorrect.';
    case 'auth/email-already-in-use':      return 'An account with this email already exists.';
    case 'auth/weak-password':             return 'Password is too weak. Use 8+ chars with a letter and number.';
    case 'auth/network-request-failed':    return 'No internet connection. Please try again when online.';
    case 'auth/too-many-requests':         return 'Too many attempts. Please wait a minute and try again.';
    default:                               return 'Something went wrong. Please try again.';
  }
}

export const authService: AuthBackend = isFirebaseConfigured
  ? new FirebaseAuthService()
  : new LocalAuthService();

export const authMode: AuthMode = authService.mode;
