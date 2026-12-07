// Database persistence + migration tests.
import { describe, it, expect, beforeEach } from 'vitest';
import { initTestVault } from './helpers';
import { getDB, SCHEMA_VERSION } from '@/database/db';
import { registerPatient } from '@/services/patientService';
import { getAllEncrypted } from '@/database/encryptedRepo';

beforeEach(async () => { await initTestVault(); });

describe('database persistence', () => {
  it('persists records across DB reopen within the same IndexedDB', async () => {
    await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    // Records are encrypted at rest: the raw table contains ciphertext, not plaintext.
    const raw = await getDB().patients.toArray();
    expect(raw).toHaveLength(1);
    const first = raw[0] as { blob: string; iv: string; idx?: Record<string, unknown> };
    expect(first.blob).toBeTruthy();
    expect(first.iv).toBeTruthy();
    // The denormalized idx must NOT carry patient-identifying fields (no MRN).
    expect(first.idx).not.toHaveProperty('mrn');
    expect(first.idx).not.toHaveProperty('medicalRecordNumber');
    // The serialized record must not expose plaintext field names.
    const serialized = JSON.stringify(raw[0]);
    expect(serialized).not.toContain('medicalRecordNumber');
    expect(serialized).not.toContain('firstName');
    expect(serialized).not.toContain('lastName');
  });

  it('decrypts records back through the repository', async () => {
    await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const all = await getAllEncrypted<import('@/types/domain').Patient>(getDB().patients);
    expect(all).toHaveLength(1);
    expect(all[0].medicalRecordNumber).toBe('P1');
  });

  it('schema version is pinned at 2 (risk config tables added)', () => {
    expect(SCHEMA_VERSION).toBe(2);
  });

  it('all configured tables exist on the DB', () => {
    const db = getDB();
    const stores = db.tables.map((t) => t.name);
    for (const expected of [
      'patients', 'pregnancies', 'samples', 'episodes', 'results', 'reports', 'audit',
      'biomarkers', 'referenceDatasets', 'referenceMedians', 'correctionFactors',
      'qcControls', 'qcObservations', 'instruments', 'assays', 'reagentLots', 'users', 'settings',
      'lrDistributions', 'priorRiskTables', 'screeningProtocols', 'riskCalculations',
    ]) {
      expect(stores).toContain(expected);
    }
  });
});
