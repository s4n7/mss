// Integration test helpers: initialize vault + fresh DB per test.
import { initializeVault, lock } from '@/security/session';
import { getDB, _resetDBForTest } from '@/database/db';

/** Initialize a fresh vault for each test. Must be awaited. */
export async function initTestVault(password = 'TestPw123!'): Promise<void> {
  localStorage.clear();
  lock();
  _resetDBForTest();
  await initializeVault(password);
  // Ensure no stale records survive from a prior test (belt and suspenders,
  // since fake-indexeddb reset timing can vary across vitest versions).
  const db = getDB();
  await db.transaction(
    'rw',
    [db.patients, db.pregnancies, db.samples, db.episodes, db.results, db.reports, db.audit,
     db.biomarkers, db.referenceDatasets, db.referenceMedians, db.correctionFactors,
     db.qcControls, db.qcObservations, db.instruments, db.assays, db.reagentLots, db.users, db.settings,
     db.lrDistributions, db.priorRiskTables, db.screeningProtocols, db.riskCalculations],
    async () => {
      await Promise.all([
        db.patients.clear(), db.pregnancies.clear(), db.samples.clear(), db.episodes.clear(),
        db.results.clear(), db.reports.clear(), db.audit.clear(),
        db.biomarkers.clear(), db.referenceDatasets.clear(), db.referenceMedians.clear(),
        db.correctionFactors.clear(), db.qcControls.clear(), db.qcObservations.clear(),
        db.instruments.clear(), db.assays.clear(), db.reagentLots.clear(),
        db.users.clear(), db.settings.clear(),
        db.lrDistributions.clear(), db.priorRiskTables.clear(),
        db.screeningProtocols.clear(), db.riskCalculations.clear(),
      ]);
    },
  );
}

/** Wipe all tables (used to test duplicate-restore protection, etc.). */
export async function wipeDB(): Promise<void> {
  const db = getDB();
  await db.transaction(
    'rw',
    [db.patients, db.pregnancies, db.samples, db.episodes, db.results, db.reports, db.audit,
     db.biomarkers, db.referenceDatasets, db.referenceMedians, db.correctionFactors,
     db.qcControls, db.qcObservations, db.instruments, db.assays, db.reagentLots, db.users, db.settings,
     db.lrDistributions, db.priorRiskTables, db.screeningProtocols, db.riskCalculations],
    async () => {
      await Promise.all([
        db.patients.clear(), db.pregnancies.clear(), db.samples.clear(), db.episodes.clear(),
        db.results.clear(), db.reports.clear(), db.audit.clear(),
        db.biomarkers.clear(), db.referenceDatasets.clear(), db.referenceMedians.clear(),
        db.correctionFactors.clear(), db.qcControls.clear(), db.qcObservations.clear(),
        db.instruments.clear(), db.assays.clear(), db.reagentLots.clear(),
        db.users.clear(), db.settings.clear(),
        db.lrDistributions.clear(), db.priorRiskTables.clear(),
        db.screeningProtocols.clear(), db.riskCalculations.clear(),
      ]);
    },
  );
}
