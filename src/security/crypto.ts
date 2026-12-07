// Security primitives for M-Screen R.
// All patient-identifying data is encrypted with AES-256-GCM before it touches
// IndexedDB. Encryption keys are derived from a user password using PBKDF2 and
// held only in memory for the duration of an unlocked session.
//
// IMPORTANT LIMITATIONS (see docs/SECURITY.md):
// - Browser-local storage does NOT protect against a compromised device, a
//   malicious browser extension, or an attacker with full disk access.
// - The master key lives in JS memory; a sufficiently privileged attacker can
//   read it while the session is unlocked.
// - Loss of the password renders encrypted backups unrecoverable.

const subtle = globalThis.crypto.subtle;

export const PBKDF2_ITERATIONS = 200_000;
export const SALT_BYTES = 16;
export const IV_BYTES = 12; // AES-GCM standard
export const KEY_BYTES = 32; // 256-bit

export function randomBytes(n: number): Uint8Array {
  const buf = new Uint8Array(n);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

export function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

export function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) throw new Error('Invalid hex length');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return out;
}

export function toBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256(buf: ArrayBuffer | Uint8Array): Promise<string> {
  const data = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const digest = await subtle.digest('SHA-256', data);
  return toHex(digest);
}

/** Derive a 256-bit AES-GCM key from a password + salt using PBKDF2. */
export async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Derive a *verifier* (a separate key used only to check password correctness). */
export async function deriveVerifier(
  password: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    256,
  );
  return toHex(bits);
}

export interface Ciphertext {
  ciphertext: string; // base64
  iv: string; // base64
}

/** Encrypt UTF-8 plaintext with AES-256-GCM using a fresh random IV. */
export async function encryptString(key: CryptoKey, plaintext: string): Promise<Ciphertext> {
  const iv = randomBytes(IV_BYTES);
  const enc = new TextEncoder();
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext));
  return { ciphertext: toBase64(ct), iv: toBase64(iv) };
}

export async function decryptString(key: CryptoKey, ct: Ciphertext): Promise<string> {
  const iv = fromBase64(ct.iv);
  const data = fromBase64(ct.ciphertext);
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return new TextDecoder().decode(plain);
}

/** Constant-time string comparison. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
