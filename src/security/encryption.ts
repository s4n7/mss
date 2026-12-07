// Convenience wrapper around encrypt/decrypt of arbitrary JSON-serializable
// records, bound to the current in-memory session key.
import { encryptString, decryptString } from './crypto';
import { getKey } from './session';
import type { Ciphertext } from './crypto';

export async function encryptJson<T>(value: T): Promise<Ciphertext> {
  const key = getKey();
  return encryptString(key, JSON.stringify(value));
}

export async function decryptJson<T>(ct: Ciphertext): Promise<T> {
  const key = getKey();
  const text = await decryptString(key, ct);
  return JSON.parse(text) as T;
}
