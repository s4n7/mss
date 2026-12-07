// Dexie/IndexedDB schema for M-Screen R.
// Sensitive records (patients, pregnancies, samples, results, reports) are
// encrypted before persistence. We store the ciphertext in a single `blob`
// column plus denormalized, non-sensitive index fields used for queries.
import Dexie, { type Table } from 'dexie';
import type {
  Patient,
  Pregnancy,
  Sample,
  ScreeningEpisode,
  Biomarker,
  LaboratoryResult,
  ReferenceDataset,
  ReferenceMedian,
  CorrectionFactor,
  QCControl,
  QCObservation,
  Instrument,
  Assay,
  ReagentLot,
  User,
  Setting,
} from '@/types/domain';

export const SCHEMA_VERSION = 2;

// Encrypted wrapper record stored in IndexedDB.
// `indexFields` holds non-sensitive denormalized data for queries.
export interface EncryptedRecord {
  id: string;
  blob: string; // base64 AES-GCM ciphertext (JSON)
  iv: string; // base64 IV
  // Denormalized queryable fields — must NOT contain patient-identifying data.
  idx?: Record<string, string | number | boolean>;
  updatedAt: string;
}

export class MScreenRDB extends Dexie {
  patients!: Table<EncryptedRecord, string>;
  pregnancies!: Table<EncryptedRecord, string>;
  samples!: Table<EncryptedRecord, string>;
  episodes!: Table<EncryptedRecord, string>;
  results!: Table<EncryptedRecord, string>;
  reports!: Table<EncryptedRecord, string>;

  biomarkers!: Table<Biomarker, string>;
  referenceDatasets!: Table<ReferenceDataset, string>;
  referenceMedians!: Table<ReferenceMedian, string>;
  correctionFactors!: Table<CorrectionFactor, string>;
  qcControls!: Table<QCControl, string>;
  qcObservations!: Table<QCObservation, string>;
  instruments!: Table<Instrument, string>;
  assays!: Table<Assay, string>;
  reagentLots!: Table<ReagentLot, string>;
  users!: Table<User, string>;
  settings!: Table<Setting, string>;
  audit!: Table<EncryptedRecord, string>;
  // Risk configuration tables (non-PII statistical parameters).
  lrDistributions!: Table<import('@/types/risk').LRDistribution, string>;
  priorRiskTables!: Table<import('@/types/risk').PriorRiskTable, string>;
  screeningProtocols!: Table<import('@/types/risk').ScreeningProtocol, string>;
  riskCalculations!: Table<EncryptedRecord, string>;

  constructor() {
    super('msscreenr');

    // Schema version 1 — initial release. Future versions must add migrations.
    this.version(1).stores({
      // Encrypted tables: index only by id + denormalized idx fields.
      patients: 'id, idx.archived, updatedAt',
      pregnancies: 'id, idx.patientId, idx.gaSource, updatedAt',
      samples: 'id, idx.accessionNumber, idx.patientId, idx.pregnancyId, idx.status, updatedAt',
      episodes: 'id, idx.patientId, idx.pregnancyId, idx.sampleId, idx.workflow, idx.status, updatedAt',
      results: 'id, idx.sampleId, idx.episodeId, idx.biomarkerId, idx.status, updatedAt',
      reports: 'id, idx.episodeId, idx.sampleId, idx.patientId, idx.reportType, updatedAt',
      // Plain (non-clinical-PII) configuration tables.
      biomarkers: 'id, key, name, active, category, updatedAt',
      referenceDatasets: 'id, markerId, approvalStatus, version, updatedAt',
      referenceMedians: 'id, datasetId, markerId, unit, specimen, gaDays, [datasetId+gaDays]',
      correctionFactors: 'id, markerId, factorType, active, approvalStatus, updatedAt',
      qcControls: 'id, markerId, level, active, updatedAt',
      qcObservations: 'id, controlId, markerId, observationDate',
      instruments: 'id, name, active, updatedAt',
      assays: 'id, name, markerId, active, updatedAt',
      reagentLots: 'id, assayId, lotNumber, active, updatedAt',
      users: 'id, username, active, updatedAt',
      settings: 'key, updatedAt',
      // Audit events are ENCRYPTED (summaries may reference patient context).
      // Indexed by denormalized non-PII fields.
      audit: 'id, idx.category, idx.createdAt, idx.entityId, idx.severity',
    });

    // Version 2 — adds risk configuration tables (LR distributions, prior-risk
    // tables, screening protocols) and an encrypted risk-calculations store.
    // No data migration is needed; new tables are additive.
    this.version(2).stores({
      patients: 'id, idx.archived, updatedAt',
      pregnancies: 'id, idx.patientId, idx.gaSource, updatedAt',
      samples: 'id, idx.accessionNumber, idx.patientId, idx.pregnancyId, idx.status, updatedAt',
      episodes: 'id, idx.patientId, idx.pregnancyId, idx.sampleId, idx.workflow, idx.status, updatedAt',
      results: 'id, idx.sampleId, idx.episodeId, idx.biomarkerId, idx.status, updatedAt',
      reports: 'id, idx.episodeId, idx.sampleId, idx.patientId, idx.reportType, updatedAt',
      biomarkers: 'id, key, name, active, category, updatedAt',
      referenceDatasets: 'id, markerId, approvalStatus, version, updatedAt',
      referenceMedians: 'id, datasetId, markerId, unit, specimen, gaDays, [datasetId+gaDays]',
      correctionFactors: 'id, markerId, factorType, active, approvalStatus, updatedAt',
      qcControls: 'id, markerId, level, active, updatedAt',
      qcObservations: 'id, controlId, markerId, observationDate',
      instruments: 'id, name, active, updatedAt',
      assays: 'id, name, markerId, active, updatedAt',
      reagentLots: 'id, assayId, lotNumber, active, updatedAt',
      users: 'id, username, active, updatedAt',
      settings: 'key, updatedAt',
      audit: 'id, idx.category, idx.createdAt, idx.entityId, idx.severity',
      // New in v2:
      lrDistributions: 'id, markerId, condition, active',
      priorRiskTables: 'id, condition, active',
      screeningProtocols: 'id, name, workflow, condition, active',
      riskCalculations: 'id, idx.episodeId, idx.patientId, idx.condition, updatedAt',
    });
  }
}

let dbInstance: MScreenRDB | null = null;
export function getDB(): MScreenRDB {
  if (!dbInstance) dbInstance = new MScreenRDB();
  return dbInstance;
}

/** Test hook: drop the cached DB instance so the next getDB() rebuilds against
 * the current (possibly reset) IndexedDB. */
export function _resetDBForTest(): void {
  if (dbInstance) {
    try { dbInstance.close(); } catch { /* ignore */ }
  }
  dbInstance = null;
}

/** Test hook: inject a fresh DB instance. */
export function _setDBForTest(db: MScreenRDB): void {
  dbInstance = db;
}

export type { Patient, Pregnancy, Sample, ScreeningEpisode, Biomarker, LaboratoryResult };
