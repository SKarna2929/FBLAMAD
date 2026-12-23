import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import { AppUser } from '@/models';
import { AuthError } from './authError';
import type { AuthBackend } from './authService';

/**
 * Demo-mode auth: accounts live only on this device (AsyncStorage). Used when Supabase
 * keys aren't configured, so the full journey works offline at a venue.
 * Passwords are stored as salted SHA-256 hashes — never in plain text.
 */
const ACCOUNTS_KEY = 'twg_demo_accounts_v1';
const SESSION_KEY = 'twg_demo_session_v1';

interface StoredAccount {
  uid: string;
  email: string;
  displayName: string;
  salt: string;
  hash: string;
  createdAt: number;
  termsVersion?: string;
}

type AccountMap = Record<string, StoredAccount>;

export class LocalAuthService implements AuthBackend {
  readonly mode = 'demo' as const;
  private listeners = new Set<(user: AppUser | null) => void>();
  private current: AppUser | null = null;
  private ready: Promise<void>;

  constructor() {
    this.ready = this.restoreSession();
  }

  onAuthChange(cb: (user: AppUser | null) => void): () => void {
    this.listeners.add(cb);
    this.ready.then(() => {
      if (this.listeners.has(cb)) cb(this.current);
    });
    return () => {
      this.listeners.delete(cb);
    };
  }

  async signUpEmail(email: string, password: string, displayName: string, termsVersion: string): Promise<AppUser> {
    await this.ready;
    const key = normalize(email);
    const accounts = await readAccounts();
    if (accounts[key]) throw new AuthError('An account with this email already exists on this device.');
    const salt = Crypto.randomUUID();
    const account: StoredAccount = {
      uid: `demo-${Crypto.randomUUID()}`,
      email: key,
      displayName,
      salt,
      hash: await hashPassword(password, salt),
      createdAt: Date.now(),
      termsVersion,
    };
    accounts[key] = account;
    await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    return this.startSession(account);
  }

  async signInEmail(email: string, password: string): Promise<AppUser> {
    await this.ready;
    const account = (await readAccounts())[normalize(email)];
    if (!account || (await hashPassword(password, account.salt)) !== account.hash) {
      throw new AuthError('Email or password is incorrect.');
    }
    return this.startSession(account);
  }

  async signInWithGoogleIdToken(): Promise<AppUser> {
    throw new AuthError('Google sign-in isn’t available in Demo mode.');
  }

  async sendPasswordReset(): Promise<void> {
    throw new AuthError('Demo accounts can’t reset passwords. Create a new traveler instead.');
  }

  /** Forgets the account on this device; the shared demo trips are cleaned up by accountService. */
  async deleteAccount(): Promise<void> {
    await this.ready;
    const uid = this.current?.uid;
    if (!uid) throw new AuthError('Sign in to delete your account.');
    const accounts = await readAccounts();
    const kept = Object.fromEntries(Object.entries(accounts).filter(([, a]) => a.uid !== uid));
    await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(kept));
  }

  async signOut(): Promise<void> {
    await AsyncStorage.removeItem(SESSION_KEY);
    this.emit(null);
  }

  private async startSession(account: StoredAccount): Promise<AppUser> {
    await AsyncStorage.setItem(SESSION_KEY, account.uid);
    const user = toUser(account);
    this.emit(user);
    return user;
  }

  private async restoreSession(): Promise<void> {
    try {
      const uid = await AsyncStorage.getItem(SESSION_KEY);
      if (!uid) return;
      const account = Object.values(await readAccounts()).find((a) => a.uid === uid);
      this.current = account ? toUser(account) : null;
    } catch {
      this.current = null;
    }
  }

  private emit(user: AppUser | null): void {
    this.current = user;
    this.listeners.forEach((l) => l(user));
  }
}

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

function toUser(a: StoredAccount): AppUser {
  return { uid: a.uid, email: a.email, displayName: a.displayName, photoUrl: null };
}

async function readAccounts(): Promise<AccountMap> {
  try {
    const raw = await AsyncStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    return parsed && typeof parsed === 'object' ? (parsed as AccountMap) : {};
  } catch {
    return {};
  }
}

function hashPassword(password: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}
