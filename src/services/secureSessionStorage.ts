import * as SecureStore from 'expo-secure-store';

/**
 * Supabase keeps the signed-in session (access + refresh token) through this storage. On phones
 * it lives in the Keychain / Android Keystore via expo-secure-store, which is encrypted by the
 * operating system. One secure slot holds about 2 KB and a session can be bigger, so the value is
 * split into numbered pieces: `<key>` holds the piece count, `<key>.0 … <key>.n-1` the pieces.
 * A missing or damaged piece reads as "signed out", never as a half session.
 */
export interface KeyValueBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface SessionStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

export function chunkedStorage(backend: KeyValueBackend, chunkSize = 1800): SessionStorage {
  const countOf = async (base: string) => {
    const n = Number(await backend.get(base));
    return Number.isInteger(n) && n > 0 ? n : 0;
  };
  const clear = async (base: string) => {
    const n = await countOf(base);
    for (let i = 0; i < n; i++) await backend.remove(`${base}.${i}`);
    await backend.remove(base);
  };
  return {
    async getItem(key) {
      const base = safeKey(key);
      const n = await countOf(base);
      if (n === 0) return null;
      let out = '';
      for (let i = 0; i < n; i++) {
        const piece = await backend.get(`${base}.${i}`);
        if (piece == null) return null;
        out += piece;
      }
      return out;
    },
    async setItem(key, value) {
      const base = safeKey(key);
      await clear(base);
      const pieces = value.match(new RegExp(`[\\s\\S]{1,${chunkSize}}`, 'g')) ?? [''];
      for (let i = 0; i < pieces.length; i++) await backend.set(`${base}.${i}`, pieces[i]);
      await backend.set(base, String(pieces.length));
    },
    async removeItem(key) {
      await clear(safeKey(key));
    },
  };
}

/** For tests. */
export class MemoryBackend implements KeyValueBackend {
  map = new Map<string, string>();
  async get(key: string) {
    return this.map.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.map.set(key, value);
  }
  async remove(key: string) {
    this.map.delete(key);
  }
}

const secureStoreBackend: KeyValueBackend = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }),
  remove: (key) => SecureStore.deleteItemAsync(key),
};

export const secureSessionStorage: SessionStorage = chunkedStorage(secureStoreBackend);
