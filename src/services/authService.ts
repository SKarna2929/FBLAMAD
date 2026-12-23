import { isSupabaseConfigured } from '@/config/supabase';
import { AppUser } from '@/models';
import { AuthError } from './authError';
import { LocalAuthService } from './localAuthService';
import { SupabaseAuthService } from './supabaseAuthService';

export { AuthError };

export type AuthMode = 'supabase' | 'demo';

/**
 * Strategy interface: the stores talk to this, never to Supabase directly. The Supabase
 * implementation is used when app.json has the project settings; otherwise the on-device Demo
 * implementation keeps the whole sign-up journey working offline (venue Wi-Fi safe).
 */
export interface AuthBackend {
  readonly mode: AuthMode;
  onAuthChange(cb: (user: AppUser | null) => void): () => void;
  /** `termsVersion` records which terms the person accepted. */
  signUpEmail(email: string, password: string, displayName: string, termsVersion: string): Promise<AppUser>;
  signInEmail(email: string, password: string): Promise<AppUser>;
  signInWithGoogleIdToken(idToken: string): Promise<AppUser>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
  /** Deletes the account and its shared data. The caller clears the phone and then signs out. */
  deleteAccount(needTokens: string[]): Promise<void>;
}

export const authService: AuthBackend = isSupabaseConfigured ? new SupabaseAuthService() : new LocalAuthService();

export const authMode: AuthMode = authService.mode;
