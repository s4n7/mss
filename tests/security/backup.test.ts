// Backup and restore tests: encryption, integrity, wrong password, duplicate protection.
import { describe, it, expect, beforeEach } from 'vitest';
import { initTestVault } from '../integration/helpers';
import { createBackup, restoreBackup, clearAllData } from '@/services/backupService';
import { registerPatient } from '@/services/patientService';
import { createPregnancy } from '@/services/pregnancyService';
import { registerSample } from '@/services/sampleService';
import { listPatients } from '@/services/patientService';

beforeEach(async () => { await initTestVault(); });

async function seedData() {
  const p = await registerPatient({ medicalRecordNumber: 'B1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
  const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
  await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'S1', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
}

describe('backup and restore', () => {
  it('creates an encrypted backup envelope', async () => {
    await seedData();
    const json = await createBackup('BackupPw123!');
    const env = JSON.parse(json);
    expect(env.format).toBe('m-screen-r-backup');
    expect(env.version).toBe(1);
    expect(env.kdf.algorithm).toBe('PBKDF2');
    expect(env.kdf.iterations).toBeGreaterThanOrEqual(100_000);
    expect(env.ciphertext).toBeTruthy();
    expect(env.iv).toBeTruthy();
    expect(env.payloadHash).toHaveLength(64);
    expect(env.recordCount.patients).toBe(1);
    // The envelope must not expose plaintext patient field names or values.
    // (Ciphertext is base64 of AES-GCM output; we assert structural plaintext
    // leakage rather than substring matching against short values like "B1",
    // which can collide with base64 alphabet characters.)
    expect(json).not.toContain('medicalRecordNumber');
    expect(json).not.toContain('firstName');
    expect(json).not.toContain('lastName');
    expect(json).not.toContain('dateOfBirth');
  });

  it('restores with the correct password', async () => {
    await seedData();
    const json = await createBackup('BackupPw123!');
    await clearAllData();
    expect((await listPatients()).length).toBe(0);
    const res = await restoreBackup(json, 'BackupPw123!', { preventDuplicate: true });
    expect(res.restored).toBe(true);
    expect(res.counts.patients).toBe(1);
    expect((await listPatients()).length).toBe(1);
  });

  it('rejects wrong backup password', async () => {
    await seedData();
    const json = await createBackup('BackupPw123!');
    await clearAllData();
    await expect(restoreBackup(json, 'WrongPw123!', { preventDuplicate: true })).rejects.toThrow();
  });

  it('rejects corrupted payload (hash mismatch)', async () => {
    await seedData();
    const json = await createBackup('BackupPw123!');
    await clearAllData();
    const env = JSON.parse(json);
    env.payloadHash = '0'.repeat(64); // tamper
    await expect(restoreBackup(JSON.stringify(env), 'BackupPw123!', { preventDuplicate: true })).rejects.toThrow('integrity');
  });

  it('refuses to restore over existing data (duplicate protection)', async () => {
    await seedData();
    const json = await createBackup('BackupPw123!');
    // data still present
    await expect(restoreBackup(json, 'BackupPw123!', { preventDuplicate: true })).rejects.toThrow('duplicate');
  });

  it('allows overwrite restore when preventDuplicate=false', async () => {
    await seedData();
    const json = await createBackup('BackupPw123!');
    const res = await restoreBackup(json, 'BackupPw123!', { preventDuplicate: false });
    expect(res.restored).toBe(true);
  });

  it('rejects backup passwords shorter than 8 chars', async () => {
    await expect(createBackup('short')).rejects.toThrow();
  });

  it('rejects non-backup JSON', async () => {
    await expect(restoreBackup('{"foo":1}', 'BackupPw123!', { preventDuplicate: true })).rejects.toThrow();
  });
});
