// Session key management: lock/unlock, session timeout, in-memory key only.
import {
  PBKDF2_ITERATIONS,
  SALT_BYTES,
  deriveKey,
  deriveVerifier,
  constantTimeEqual,
  randomBytes,
  toHex,
} from './crypto';

const VAULT_SALT_KEY = 'vault.salt'; // stored unencrypted (salt is not secret)
const VAULT_VERIFIER_KEY = 'vault.verifier'; // stored unencrypted (verifier check)
const VAULT_ITERATIONS_KEY = 'vault.iterations';

// In-memory key — never persisted.
let sessionKey: CryptoKey | null = null;
let sessionStartedAt = 0;
let sessionTimeoutMs = 15 * 60 * 1000; // 15 minutes default
let lastActivityAt = 0;
let lockListeners: Array<() => void> = [];

export function onLock(fn: () => void): () => void {
  lockListeners.push(fn);
  return () => {
    lockListeners = lockListeners.filter((f) => f !== fn);
  };
}

function notifyLock(): void {
  for (const fn of lockListeners) {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  }
}

/** Whether a vault has been initialized (password set). */
export function isVaultInitialized(): boolean {
  return localStorage.getItem(VAULT_SALT_KEY) !== null;
}

function getVaultSalt(): Uint8Array | null {
  const hex = localStorage.getItem(VAULT_SALT_KEY);
  if (!hex) return null;
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return arr;
}

export function getIterations(): number {
  const v = localStorage.getItem(VAULT_ITERATIONS_KEY);
  return v ? parseInt(v, 10) : PBKDF2_ITERATIONS;
}

/**
 * Initialize the vault. Called the first time a user sets a password.
 * Generates a fresh salt and stores a verifier so future unlock attempts can
 * be checked without storing the password.
 */
export async function initializeVault(password: string): Promise<void> {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  const salt = randomBytes(SALT_BYTES);
  const iterations = PBKDF2_ITERATIONS;
  const verifier = await deriveVerifier(password, salt, iterations);
  localStorage.setItem(VAULT_SALT_KEY, toHex(salt));
  localStorage.setItem(VAULT_VERIFIER_KEY, verifier);
  localStorage.setItem(VAULT_ITERATIONS_KEY, String(iterations));
  sessionKey = await deriveKey(password, salt, iterations);
  sessionStartedAt = Date.now();
  lastActivityAt = sessionStartedAt;
}

/**
 * Unlock with an existing password. Throws on wrong password.
 */
export async function unlock(password: string): Promise<void> {
  const salt = getVaultSalt();
  if (!salt) throw new Error('Vault is not initialized.');
  const iterations = getIterations();
  const expected = localStorage.getItem(VAULT_VERIFIER_KEY);
  if (!expected) throw new Error('Vault verifier missing.');
  const actual = await deriveVerifier(password, salt, iterations);
  if (!constantTimeEqual(expected, actual)) {
    throw new Error('Incorrect password.');
  }
  sessionKey = await deriveKey(password, salt, iterations);
  sessionStartedAt = Date.now();
  lastActivityAt = sessionStartedAt;
}

export function lock(): void {
  sessionKey = null;
  notifyLock();
}

export function isUnlocked(): boolean {
  return sessionKey !== null;
}

export function getKey(): CryptoKey {
  if (!sessionKey) throw new Error('Session is locked.');
  lastActivityAt = Date.now();
  return sessionKey;
}

export function setSessionTimeoutMs(ms: number): void {
  sessionTimeoutMs = Math.max(30_000, ms);
}

export function getSessionTimeoutMs(): number {
  return sessionTimeoutMs;
}

/** Returns true if the session has been idle past the timeout. */
export function checkSessionTimeout(): boolean {
  if (!sessionKey) return true;
  if (Date.now() - lastActivityAt > sessionTimeoutMs) {
    lock();
    return true;
  }
  return false;
}

export function touch(): void {
  lastActivityAt = Date.now();
}
