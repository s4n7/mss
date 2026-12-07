// Security tests: session lock/unlock, wrong-password rejection, vault init.
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  initializeVault, unlock, lock, isUnlocked, isVaultInitialized,
  setSessionTimeoutMs, checkSessionTimeout, touch,
} from '@/security/session';
import { encryptJson, decryptJson } from '@/security/encryption';

beforeEach(async () => {
  localStorage.clear();
  lock();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('session security', () => {
  it('isVaultInitialized is false before init', () => {
    expect(isVaultInitialized()).toBe(false);
  });

  it('rejects short passwords on init', async () => {
    await expect(initializeVault('short')).rejects.toThrow();
  });

  it('initializes and unlocks the vault', async () => {
    await initializeVault('StrongPw123!');
    expect(isVaultInitialized()).toBe(true);
    expect(isUnlocked()).toBe(true);
  });

  it('wrong password is rejected', async () => {
    await initializeVault('StrongPw123!');
    lock();
    expect(isUnlocked()).toBe(false);
    await expect(unlock('WrongPassword!')).rejects.toThrow('Incorrect password');
    expect(isUnlocked()).toBe(false);
  });

  it('correct password unlocks', async () => {
    await initializeVault('StrongPw123!');
    lock();
    await unlock('StrongPw123!');
    expect(isUnlocked()).toBe(true);
  });

  it('encryptJson/decryptJson round-trips with the session key', async () => {
    await initializeVault('StrongPw123!');
    const data = { mrn: 'P-001', name: 'Doe' };
    const ct = await encryptJson(data);
    expect(ct.ciphertext).not.toContain('Doe');
    expect(await decryptJson(ct)).toEqual(data);
  });

  it('decryptJson fails after lock', async () => {
    await initializeVault('StrongPw123!');
    const ct = await encryptJson({ a: 1 });
    lock();
    await expect(decryptJson(ct)).rejects.toThrow();
  });

  it('session times out after idle period', async () => {
    await initializeVault('StrongPw123!');
    // Production clamps the idle timeout to a 30s minimum. Advance fake time
    // past that clamp to verify the idle-lock logic engages.
    setSessionTimeoutMs(50);
    vi.advanceTimersByTime(31_000);
    expect(checkSessionTimeout()).toBe(true);
    expect(isUnlocked()).toBe(false);
  });

  it('touch resets idle timer', async () => {
    await initializeVault('StrongPw123!');
    setSessionTimeoutMs(50);
    vi.advanceTimersByTime(15_000);
    touch();
    vi.advanceTimersByTime(15_000);
    // Still within the 30s window since the last touch.
    expect(checkSessionTimeout()).toBe(false);
  });
});
