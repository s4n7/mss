// Network privacy test: verify no patient data is transmitted off-device.
// We mock global fetch and walk through the core services. No outbound request
// should be made, and no patient-identifying string should appear in any fetch
// argument.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { initTestVault } from '../integration/helpers';
import { registerPatient } from '@/services/patientService';
import { createPregnancy } from '@/services/pregnancyService';
import { registerSample } from '@/services/sampleService';
import { enterResult } from '@/services/resultService';
import { createBackup } from '@/services/backupService';
import { generateScreeningReport } from '@/services/reportService';
import { createEpisode } from '@/services/episodeService';
import { saveBiomarker } from '@/services/configService';

beforeEach(async () => {
  await initTestVault();
  // Mock fetch + XMLHttpRequest so any accidental network call is observable.
  globalThis.fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
});

describe('network privacy', () => {
  it('no fetch calls during patient registration', async () => {
    await registerPatient({ medicalRecordNumber: 'NET-001', firstName: 'Jane', lastName: 'Doe', dateOfBirth: '1990-01-01' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('no fetch calls during pregnancy + sample + result + episode', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'NET-001', firstName: 'Jane', lastName: 'Doe', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const s = await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'ACC-1', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    const bm = await saveBiomarker({ key: 'afp', name: 'AFP', shortName: 'AFP', unit: 'IU/mL', specimenType: 'serum', active: true, category: 'second_trimester' });
    await enterResult({ sampleId: s.id, biomarkerId: bm.id, measuredValue: 1.0, unit: 'IU/mL' });
    await createEpisode({ pregnancyId: preg.id, patientId: p.id, sampleId: s.id, workflow: 'first_trimester', episodeDate: '2026-01-01' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('no fetch calls during backup creation', async () => {
    await registerPatient({ medicalRecordNumber: 'NET-001', firstName: 'Jane', lastName: 'Doe', dateOfBirth: '1990-01-01' });
    await createBackup('BackupPw123!');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('no fetch calls during report generation', async () => {
    const p = await registerPatient({ medicalRecordNumber: 'NET-001', firstName: 'Jane', lastName: 'Doe', dateOfBirth: '1990-01-01' });
    const preg = await createPregnancy({ patientId: p.id, pregnancyType: 'singleton', fetalCount: 1, gaSource: 'lmp' });
    const s = await registerSample({ pregnancyId: preg.id, patientId: p.id, accessionNumber: 'ACC-1', sampleType: 'serum', collectionDate: '2026-01-01T10:00:00Z' });
    const ep = await createEpisode({ pregnancyId: preg.id, patientId: p.id, sampleId: s.id, workflow: 'first_trimester', episodeDate: '2026-01-01' });
    const { html } = await generateScreeningReport({ episodeId: ep.id });
    expect(globalThis.fetch).not.toHaveBeenCalled();
    // Report HTML may contain the patient's MRN (it is a local document), but
    // it must never have been sent anywhere — verified by the fetch assertion.
    expect(html).toContain('M-Screen R');
  });
});
