// Unit tests for crypto primitives.
import { describe, it, expect } from 'vitest';
import {
  deriveKey, deriveVerifier, encryptString, decryptString,
  toHex, fromHex, toBase64, fromBase64, sha256, randomBytes,
  constantTimeEqual, PBKDF2_ITERATIONS,
} from '@/security/crypto';

describe('crypto primitives', () => {
  it('generates random bytes of requested length', () => {
    const a = randomBytes(16);
    const b = randomBytes(16);
    expect(a.length).toBe(16);
    expect(b.length).toBe(16);
    expect(toHex(a)).not.toBe(toHex(b));
  });

  it('hex round-trips', () => {
    const bytes = randomBytes(12);
    expect(fromHex(toHex(bytes))).toEqual(bytes);
  });

  it('base64 round-trips', () => {
    const bytes = randomBytes(20);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });

  it('derives a usable AES-GCM key from a password', async () => {
    const salt = randomBytes(16);
    const key = await deriveKey('correct horse battery', salt, 1000);
    expect(key).toBeDefined();
    expect(key.algorithm.name).toBe('AES-GCM');
  });

  it('PBKDF2 iterations are at least 100k', () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(100_000);
  });

  it('verifier is deterministic for the same password+salt', async () => {
    const salt = randomBytes(16);
    const v1 = await deriveVerifier('pw123456', salt, 1000);
    const v2 = await deriveVerifier('pw123456', salt, 1000);
    expect(v1).toBe(v2);
  });

  it('verifier differs for different passwords', async () => {
    const salt = randomBytes(16);
    const v1 = await deriveVerifier('pw123456', salt, 1000);
    const v2 = await deriveVerifier('pw654321', salt, 1000);
    expect(v1).not.toBe(v2);
  });

  it('encrypts and decrypts a string', async () => {
    const salt = randomBytes(16);
    const key = await deriveKey('pw123456', salt, 1000);
    const ct = await encryptString(key, 'patient data');
    expect(ct.ciphertext).not.toContain('patient data');
    const pt = await decryptString(key, ct);
    expect(pt).toBe('patient data');
  });

  it('decryption with wrong key fails', async () => {
    const salt = randomBytes(16);
    const key1 = await deriveKey('pw123456', salt, 1000);
    const key2 = await deriveKey('different', salt, 1000);
    const ct = await encryptString(key1, 'secret');
    await expect(decryptString(key2, ct)).rejects.toThrow();
  });

  it('each encryption uses a fresh IV', async () => {
    const salt = randomBytes(16);
    const key = await deriveKey('pw123456', salt, 1000);
    const a = await encryptString(key, 'x');
    const b = await encryptString(key, 'x');
    expect(a.iv).not.toBe(b.iv);
  });

  it('sha256 is deterministic', async () => {
    const h1 = await sha256(new TextEncoder().encode('abc'));
    const h2 = await sha256(new TextEncoder().encode('abc'));
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64); // 32 bytes hex
  });

  it('constantTimeEqual returns true for equal strings', () => {
    expect(constantTimeEqual('abcdef', 'abcdef')).toBe(true);
  });
  it('constantTimeEqual returns false for different strings', () => {
    expect(constantTimeEqual('abcdef', 'abcdeg')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });
});
