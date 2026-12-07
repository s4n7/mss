// Risk service integration tests.
import { describe, it, expect, beforeEach } from 'vitest';
import { initTestVault } from './helpers';
import { registerPatient } from '@/services/patientService';
import { createPregnancy } from '@/services/pregnancyService';
import { registerSample } from '@/services/sampleService';
import { createEpisode } from '@/services/episodeService';
import { enterResult, technicalReview, authorize } from '@/services/resultService';
import { saveBiomarker, saveReferenceDataset, setReferenceDatasetStatus, addReferenceMedian, saveCorrectionFactor } from '@/services/configService';
import { saveLRDistribution, savePriorRiskTable, importPriorRiskCSV } from '@/services/riskConfigService';
import { calculateEpisodeRisk, latestRiskForEpisode } from '@/services/riskService';

beforeEach(async () => { await initTestVault(); });

async function seedEpisode() {
  const bm = await saveBiomarker({ key: 'papp_a', name: 'PAPP-A', shortName: 'PAPP-A', unit: 'mIU/mL', specimenType: 'serum', active: true, category: 'first_trimester' });
  const p = await registerPatient({ medicalRecordNumber: 'P1', firstName: 'A', lastName: 'B', dateOfBirth: '1990-01-01' });
  const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp', lmpDate: '2026-01-01', weightKg: 70 });
  const s = await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'A1', sampleType: 'serum', collectionDate: '2026-03-15T10:00:00Z' });
  const ep = await createEpisode({ pregnancyId: preg.id, patientId: p.id, sampleId: s.id, workflow: 'first_trimester', episodeDate: '2026-03-15' });
  // reference dataset + median (approved)
  const ds = await saveReferenceDataset({ name: 'ds', markerId: bm.id, unit: 'mIU/mL', specimen: 'serum', source: 's', validationEvidence: 's', approvalStatus: 'draft', version: 1 } as never);
  await setReferenceDatasetStatus(ds.id, 'approved');
  await addReferenceMedian({ datasetId: ds.id, markerId: bm.id, unit: 'mIU/mL', specimen: 'serum', gaDays: 73, medianValue: 1.0 });
  // enter + authorize a result
  const r = await enterResult({ sampleId: s.id, biomarkerId: bm.id, measuredValue: 1.5, unit: 'mIU/mL' });
  await technicalReview(r.id, 'rev');
  await authorize(r.id, 'auth');
  return { bm, p, preg, s, ep };
}

describe('risk service', () => {
  it('returns unconfigured result when no LR distribution / prior table', async () => {
    const { ep } = await seedEpisode();
    const res = await calculateEpisodeRisk({ episodeId: ep.id, conditions: ['trisomy_21'] });
    expect(res.results).toHaveLength(1);
    expect(res.results[0].configured).toBe(false);
    expect(res.results[0].posteriorRisk).toBeNull();
  });

  it('computes a posterior risk when fully configured', async () => {
    const { bm, ep } = await seedEpisode();
    await saveLRDistribution({
      markerId: bm.id, condition: 'trisomy_21',
      affectedLog10Mean: -0.2, affectedLog10Sd: 0.3,
      unaffectedLog10Mean: 0.0, unaffectedLog10Sd: 0.3,
      active: true, source: 's',
    } as never);
    const t = await savePriorRiskTable({
      name: 'T21 prior', condition: 'trisomy_21', active: true, source: 's', points: [],
    } as never);
    await importPriorRiskCSV(t.id, 'maternalAge,gaDays,risk\n35,73,0.003\n35,84,0.0035\n40,73,0.01\n40,84,0.012');
    const res = await calculateEpisodeRisk({ episodeId: ep.id, conditions: ['trisomy_21'] });
    expect(res.results).toHaveLength(1);
    expect(res.results[0].configured).toBe(true);
    expect(res.results[0].posteriorRisk).not.toBeNull();
    expect(res.results[0].riskRatio).toBeTruthy();
    expect(res.results[0].markers[0].correctedMoM).not.toBeNull();
  });

  it('applies an active correction factor', async () => {
    const { bm, ep } = await seedEpisode();
    await saveLRDistribution({ markerId: bm.id, condition: 'trisomy_21', affectedLog10Mean: -0.2, affectedLog10Sd: 0.3, unaffectedLog10Mean: 0.0, unaffectedLog10Sd: 0.3, active: true, source: 's' } as never);
    const t = await savePriorRiskTable({ name: 'T21', condition: 'trisomy_21', active: true, source: 's', points: [] } as never);
    await importPriorRiskCSV(t.id, 'maternalAge,gaDays,risk\n35,73,0.003\n35,84,0.0035\n40,73,0.01\n40,84,0.012');
    // correction factor ×1.2 (created inactive by safety guard, then activated)
    const cf = await saveCorrectionFactor({ name: 'weight', markerId: bm.id, factorType: 'weight', parametersJson: JSON.stringify({ factor: 1.2 }), active: false, approvalStatus: 'approved', source: 's', validationEvidence: 's' } as never);
    await saveCorrectionFactor({ ...cf, active: true } as never);
    const res = await calculateEpisodeRisk({ episodeId: ep.id, conditions: ['trisomy_21'] });
    const m = res.results[0].markers[0];
    expect(m.correctionApplied).not.toBeNull();
    expect(m.correctionApplied!.factor).toBeCloseTo(1.2, 6);
    // measured 1.5 / median 1.0 = 1.5 raw; ×1.2 = 1.8 corrected
    expect(m.correctedMoM).toBeCloseTo(1.8, 6);
  });

  it('persists the calculation and latestRiskForEpisode retrieves it', async () => {
    const { bm, ep } = await seedEpisode();
    await saveLRDistribution({ markerId: bm.id, condition: 'trisomy_21', affectedLog10Mean: -0.2, affectedLog10Sd: 0.3, unaffectedLog10Mean: 0.0, unaffectedLog10Sd: 0.3, active: true, source: 's' } as never);
    const t = await savePriorRiskTable({ name: 'T21', condition: 'trisomy_21', active: true, source: 's', points: [] } as never);
    await importPriorRiskCSV(t.id, 'maternalAge,gaDays,risk\n35,73,0.003\n35,84,0.0035\n40,73,0.01\n40,84,0.012');
    await calculateEpisodeRisk({ episodeId: ep.id, conditions: ['trisomy_21'] });
    const latest = await latestRiskForEpisode(ep.id);
    expect(latest.length).toBeGreaterThanOrEqual(1);
    expect(latest.find((r) => r.condition === 'trisomy_21')).toBeTruthy();
  });

  it('computes multiple conditions in one call', async () => {
    const { bm, ep } = await seedEpisode();
    await saveLRDistribution({ markerId: bm.id, condition: 'trisomy_21', affectedLog10Mean: -0.2, affectedLog10Sd: 0.3, unaffectedLog10Mean: 0.0, unaffectedLog10Sd: 0.3, active: true, source: 's' } as never);
    await saveLRDistribution({ markerId: bm.id, condition: 'trisomy_18', affectedLog10Mean: -0.3, affectedLog10Sd: 0.3, unaffectedLog10Mean: 0.0, unaffectedLog10Sd: 0.3, active: true, source: 's' } as never);
    const t21 = await savePriorRiskTable({ name: 'T21', condition: 'trisomy_21', active: true, source: 's', points: [] } as never);
    await importPriorRiskCSV(t21.id, 'maternalAge,gaDays,risk\n35,73,0.003\n35,84,0.0035\n40,73,0.01\n40,84,0.012');
    const t18 = await savePriorRiskTable({ name: 'T18', condition: 'trisomy_18', active: true, source: 's', points: [] } as never);
    await importPriorRiskCSV(t18.id, 'maternalAge,gaDays,risk\n35,73,0.0005\n35,84,0.0006\n40,73,0.002\n40,84,0.0025');
    const res = await calculateEpisodeRisk({ episodeId: ep.id, conditions: ['trisomy_21', 'trisomy_18'] });
    expect(res.results).toHaveLength(2);
    expect(res.results.every((r) => r.configured)).toBe(true);
  });
});
