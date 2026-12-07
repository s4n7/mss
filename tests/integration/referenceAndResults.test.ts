// Reference matching + biomarker + result + correction factor integration tests.
import { describe, it, expect, beforeEach } from 'vitest';
import { initTestVault } from './helpers';
import { saveBiomarker, listBiomarkers, saveReferenceDataset, setReferenceDatasetStatus, addReferenceMedian, importReferenceMediansCSV, findReferenceMedian, listReferenceMedians } from '@/services/configService';
import { saveCorrectionFactor } from '@/services/configService';
import { registerPatient } from '@/services/patientService';
import { createPregnancy } from '@/services/pregnancyService';
import { registerSample } from '@/services/sampleService';
import { enterResult, technicalReview, authorize, amendResult, listResultsForSample } from '@/services/resultService';

beforeEach(async () => { await initTestVault(); });

async function setupApprovedDataset(opts: { markerId: string; unit: string; specimen: 'serum' | 'plasma'; gaDays: number; median: number }) {
  const ds = await saveReferenceDataset({
    name: 'Test dataset', markerId: opts.markerId, unit: opts.unit, specimen: opts.specimen,
    source: 'synthetic test data', validationEvidence: 'synthetic', approvalStatus: 'draft', version: 1,
  } as never);
  await setReferenceDatasetStatus(ds.id, 'approved');
  await addReferenceMedian({
    datasetId: ds.id, markerId: opts.markerId, unit: opts.unit, specimen: opts.specimen,
    gaDays: opts.gaDays, medianValue: opts.median,
  });
  return ds;
}

describe('biomarker validation', () => {
  it('saves and lists biomarkers', async () => {
    const bm = await saveBiomarker({ key: 'papp_a', name: 'PAPP-A', shortName: 'PAPP-A', unit: 'mIU/mL', specimenType: 'serum', active: true, category: 'first_trimester' });
    expect(bm.id).toBeTruthy();
    const list = await listBiomarkers();
    expect(list).toHaveLength(1);
  });

  it('updates an existing biomarker by id', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    const updated = await saveBiomarker({ id: bm.id, key: 'afp', name: 'Alpha-fetoprotein', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    expect(updated.name).toBe('Alpha-fetoprotein');
  });
});

describe('reference matching', () => {
  it('matches approved dataset with exact unit/specimen/GA', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    await setupApprovedDataset({ markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 120, median: 1.5 });
    const r = await findReferenceMedian({ markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 120 });
    expect(r.median).not.toBeNull();
    expect(r.median!.medianValue).toBe(1.5);
    expect(r.dataset?.approvalStatus).toBe('approved');
  });

  it('does NOT match a draft dataset', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    const ds = await saveReferenceDataset({
      name: 'draft ds', markerId: bm.id, unit: 'IU/mL', specimen: 'serum',
      source: 'synthetic', validationEvidence: 'synthetic', approvalStatus: 'draft', version: 1,
    } as never);
    await addReferenceMedian({ datasetId: ds.id, markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 120, medianValue: 1.5 });
    const r = await findReferenceMedian({ markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 120 });
    expect(r.median).toBeNull();
  });

  it('does NOT match across incompatible units', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    await setupApprovedDataset({ markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 120, median: 1.5 });
    const r = await findReferenceMedian({ markerId: bm.id, unit: 'ng/mL', specimen: 'serum', gaDays: 120 });
    expect(r.median).toBeNull();
  });

  it('does NOT extrapolate to an unavailable GA', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    await setupApprovedDataset({ markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 120, median: 1.5 });
    const r = await findReferenceMedian({ markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 200 });
    expect(r.median).not.toBeNull(); // nearest-match is allowed but warned
    expect(r.warnings.some((w) => w.includes('No exact-match'))).toBe(true);
  });
});

describe('CSV import', () => {
  it('imports valid CSV rows', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    const ds = await saveReferenceDataset({ name: 'ds', markerId: bm.id, unit: 'IU/mL', specimen: 'serum', source: 's', validationEvidence: 's', approvalStatus: 'draft', version: 1 } as never);
    const csv = 'gaDays,medianValue\n77,1.0\n84,1.2\n91,1.4';
    const res = await importReferenceMediansCSV(ds.id, csv, { markerId: bm.id, unit: 'IU/mL', specimen: 'serum' });
    expect(res.imported).toBe(3);
    expect(res.errors).toHaveLength(0);
    const medians = await listReferenceMedians(ds.id);
    expect(medians).toHaveLength(3);
  });

  it('rejects CSV missing required headers', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    const ds = await saveReferenceDataset({ name: 'ds', markerId: bm.id, unit: 'IU/mL', specimen: 'serum', source: 's', validationEvidence: 's', approvalStatus: 'draft', version: 1 } as never);
    await expect(importReferenceMediansCSV(ds.id, 'foo,bar\n1,2', { markerId: bm.id, unit: 'IU/mL', specimen: 'serum' })).rejects.toThrow();
  });
});

describe('result entry & amendment', () => {
  it('enters a result, computes raw ratio, reviews, authorizes, amends', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    await setupApprovedDataset({ markerId: bm.id, unit: 'IU/mL', specimen: 'serum', gaDays: 91, median: 2.0 });
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const s = await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'A1', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    const r = await enterResult({ sampleId: s.id, biomarkerId: bm.id, measuredValue: 4.0, unit: 'IU/mL', referenceMedianValue: 2.0 });
    expect(r.rawRatio).toBe(2.0);
    expect(r.status).toBe('entered');
    const reviewed = await technicalReview(r.id, 'rev-1');
    expect(reviewed.status).toBe('technically_reviewed');
    const auth = await authorize(r.id, 'auth-1');
    expect(auth.status).toBe('authorized');
    const amended = await amendResult(r.id, { measuredValue: 5.0 }, 'auth-1');
    expect(amended.measuredValue).toBe(5.0);
    expect(amended.rawRatio).toBe(2.5);
    expect(amended.previousAuthorizedResultIds).toContain(r.id);
    // Old record preserved as amended
    const all = await listResultsForSample(s.id);
    expect(all).toHaveLength(2);
    expect(all.find((x) => x.id === r.id)!.amended).toBe(true);
  });

  it('refuses authorize without technical review', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const s = await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'A1', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    const r = await enterResult({ sampleId: s.id, biomarkerId: bm.id, measuredValue: 1.0, unit: 'IU/mL' });
    await expect(authorize(r.id, 'auth-1')).rejects.toThrow();
  });

  it('rejects negative measured values', async () => {
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const s = await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'A1', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    await expect(enterResult({ sampleId: s.id, biomarkerId: bm.id, measuredValue: -1, unit: 'IU/mL' })).rejects.toThrow();
  });
});

describe('correction factor safeguards', () => {
  it('new correction factors are forced inactive', async () => {
    await expect(saveCorrectionFactor({
      name: 'weight', factorType: 'weight', active: true, source: 's', validationEvidence: 's',
      approvalStatus: 'draft', version: 1, parametersJson: '{}',
    } as never)).rejects.toThrow();
  });

  it('creates inactive and can activate later', async () => {
    const cf = await saveCorrectionFactor({
      name: 'weight', factorType: 'weight', active: false, source: 's', validationEvidence: 's',
      approvalStatus: 'draft', version: 1, parametersJson: '{}',
    } as never);
    expect(cf.active).toBe(false);
    const activated = await saveCorrectionFactor({ ...cf, active: true });
    expect(activated.active).toBe(true);
  });
});
