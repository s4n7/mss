// Sample + pregnancy service integration tests.
import { describe, it, expect, beforeEach } from 'vitest';
import { registerPatient } from '@/services/patientService';
import { createPregnancy, listPregnanciesForPatient, updatePregnancy, approveGestationalAge } from '@/services/pregnancyService';
import { registerSample, getSampleByAccession, listSamples, SampleValidationError } from '@/services/sampleService';
import { initTestVault } from './helpers';

beforeEach(async () => { await initTestVault(); });

describe('pregnancy service', () => {
  it('creates a pregnancy and lists it for the patient', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp', lmpDate: '2026-01-01' });
    expect(preg.patientId).toBe(p.id);
    const list = await listPregnanciesForPatient(p.id);
    expect(list).toHaveLength(1);
  });

  it('refuses silent GA source change without approval', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    await expect(updatePregnancy(preg.id, { gaSource: 'ultrasound_crl' })).rejects.toThrow();
  });

  it('allows GA source change with explicit approval', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const updated = await updatePregnancy(preg.id, { gaSource: 'ultrasound_crl', gaApproved: true });
    expect(updated.gaSource).toBe('ultrasound_crl');
  });

  it('approves GA and records approver', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const approved = await approveGestationalAge(preg.id, 'approver-1');
    expect(approved.gaApproved).toBe(true);
    expect(approved.gaApprovedBy).toBe('approver-1');
    expect(approved.gaApprovedAt).toBeTruthy();
  });

  it('computes BMI from weight/height on create', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp', weightKg: 70, heightCm: 170 });
    expect(preg.bmi).toBe(24.2);
  });
});

describe('sample service', () => {
  it('registers a sample with unique accession', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const s = await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'ACC-001', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    expect(s.accessionNumber).toBe('ACC-001');
    const found = await getSampleByAccession('ACC-001');
    expect(found?.id).toBe(s.id);
  });

  it('rejects duplicate accession number', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'DUP', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    await expect(registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'DUP', sampleType: 'serum', collectionDate: '2026-01-02T10:00:00Z' })).rejects.toThrow(SampleValidationError);
  });

  it('validates required fields', async () => {
    await expect(registerSample({ pregnancyId: '', patientId: '', accessionNumber: '', sampleType: 'serum', collectionDate: '' })).rejects.toThrow();
  });

  it('lists samples filtered by status', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'A1', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'A2', sampleType: 'serum', collectionDate: '2026-01-02T10:00:00Z', status: 'received' });
    const registered = await listSamples({ status: 'registered' });
    expect(registered).toHaveLength(1);
    expect(registered[0].accessionNumber).toBe('A1');
  });
});
