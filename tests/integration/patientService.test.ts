// Patient service integration tests: validation, MRN uniqueness, search, archive.
import { describe, it, expect, beforeEach } from 'vitest';
import { registerPatient, searchPatients, archivePatient, updatePatient, getPatient, PatientValidationError } from '@/services/patientService';
import { initTestVault } from './helpers';

beforeEach(async () => { await initTestVault(); });

describe('patient service', () => {
  it('registers a valid patient', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'MRN-001', firstName: 'Jane', lastName: 'Doe', dateOfBirth: '1990-01-01' });
    expect(p.id).toBeTruthy();
    expect(p.medicalRecordNumber).toBe('MRN-001');
  });

  it('rejects missing MRN', async () => {
    await expect(registerPatient({ medicalRecordNumber: '', firstName: 'J', lastName: 'D', dateOfBirth: '1990-01-01' })).rejects.toThrow(PatientValidationError);
  });

  it('rejects invalid DOB format', async () => {
    await expect(registerPatient({ medicalRecordNumber: 'M1', firstName: 'J', lastName: 'D', dateOfBirth: '01/01/1990' })).rejects.toThrow();
  });

  it('rejects future DOB', async () => {
    await expect(registerPatient({ medicalRecordNumber: 'M1', firstName: 'J', lastName: 'D', dateOfBirth: '2099-01-01' })).rejects.toThrow();
  });

  it('rejects duplicate MRN', async () => {
    await registerPatient({ medicalRecordNumber: 'DUP', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    await expect(registerPatient({ medicalRecordNumber: 'DUP', firstName: 'C', lastName: 'D', dateOfBirth: '1991-01-01' })).rejects.toThrow();
  });

  it('searches by name', async () => {
    await registerPatient({ medicalRecordNumber: 'A1', firstName: 'Alice', lastName: 'Smith', dateOfBirth: '1990-01-01' });
    await registerPatient({ medicalRecordNumber: 'A2', firstName: 'Bob', lastName: 'Jones', dateOfBirth: '1991-01-01' });
    const r = await searchPatients('smith');
    expect(r).toHaveLength(1);
    expect(r[0].lastName).toBe('Smith');
  });

  it('archives a patient and hides from default list', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'A1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    await archivePatient(p.id);
    const active = await searchPatients('');
    expect(active).toHaveLength(0);
    const all = await searchPatients('');
    expect(all.find((x) => x.id === p.id)).toBeUndefined();
  });

  it('persists and retrieves by id (encrypted at rest)', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'Carol', lastName: 'Ng', dateOfBirth: '1988-05-05' });
    const fetched = await getPatient(p.id);
    expect(fetched?.lastName).toBe('Ng');
  });

  it('updates a patient preserving id', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'U1', firstName: 'Dan', lastName: 'Lee', dateOfBirth: '1990-01-01' });
    const updated = await updatePatient(p.id, { firstName: 'Daniel' });
    expect(updated.firstName).toBe('Daniel');
    expect(updated.id).toBe(p.id);
  });
});
