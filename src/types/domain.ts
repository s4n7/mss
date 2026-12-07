// Shared domain types for M-Screen R.
// These are pure data contracts; no patient-identifying data is typed here beyond
// what the laboratory legitimately records. Sensitive fields are encrypted at rest
// by the security service — see src/security/encryption.ts.

export type ID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // ISO 8601 with time

export type Sex = 'female' | 'male' | 'other' | 'unknown';

export type PregnancyType = 'singleton' | 'dizygotic_twin' | 'monozygotic_twin' | 'higher_order';
export type FetalCount = number;

export type GestationalAgeSource = 'lmp' | 'ultrasound_crl' | 'ultrasound_bpd' | 'ivf_transfer' | 'manual';

export type ConceptionMethod = 'spontaneous' | 'ivf_self' | 'ivf_donor_egg' | 'ivf_surrogate' | 'other';

export interface Patient {
  id: ID;
  // Encrypted at rest: name, dob, contact, identifiers.
  medicalRecordNumber: string; // local unique MRN
  firstName: string;
  lastName: string;
  dateOfBirth: ISODate;
  sex: Sex;
  // Optional contact, encrypted.
  phone?: string;
  email?: string;
  addressLine?: string;
  // Demographics for reference matching (non-identifying in many jurisdictions).
  ethnicity?: string;
  // Stored encrypted as part of record blob.
  archived: boolean;
  notes?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Pregnancy {
  id: ID;
  patientId: ID;
  // Maternal info
  maternalAgeAtLmp?: number; // years (decimal)
  weightKg?: number;
  heightCm?: number;
  bmi?: number; // computed
  smokingStatus?: 'never' | 'former' | 'current';
  diabetesStatus?: 'none' | 'pre_gestational_type1' | 'pre_gestational_type2' | 'gestational';
  ivfStatus?: boolean;
  conceptionMethod?: ConceptionMethod;
  previousPregnancyHistory?: string;
  clinicalHistory?: string;

  // Gestational dating
  lmpDate?: ISODate;
  edd?: ISODate; // estimated due date
  ultrasoundDate?: ISODate;
  crlMm?: number; // crown-rump length mm
  bpdMm?: number; // biparietal diameter mm
  gaSource: GestationalAgeSource;
  gaApproved: boolean; // explicit approval flag — never silently replace
  gaApprovedBy?: ID;
  gaApprovedAt?: ISODateTime;
  gaWeeks?: number; // computed weeks
  gaDays?: number; // computed days

  // Pregnancy characteristics
  pregnancyType: PregnancyType;
  fetalCount: FetalCount;

  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type SampleType = 'serum' | 'plasma' | 'whole_blood' | 'amniotic_fluid' | 'other';
export type SampleStatus =
  | 'registered'
  | 'received'
  | 'in_progress'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export interface Sample {
  id: ID;
  pregnancyId: ID;
  patientId: ID;
  accessionNumber: string; // unique
  sampleType: SampleType;
  collectionDate: ISODateTime;
  receivedDate?: ISODateTime;
  status: SampleStatus;
  rejectionReason?: string;
  repeatFlag?: boolean;
  dilutionFlag?: boolean;
  instrumentId?: ID;
  assayId?: ID;
  reagentLotId?: ID;
  operatorId?: ID;
  notes?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type ScreeningWorkflow =
  | 'first_trimester'
  | 'second_trimester'
  | 'double_marker'
  | 'triple_marker'
  | 'quadruple_marker'
  | 'integrated'
  | 'sequential'
  | 'ontd'
  | 'pre_eclampsia';

export interface ScreeningEpisode {
  id: ID;
  pregnancyId: ID;
  patientId: ID;
  sampleId: ID;
  workflow: ScreeningWorkflow;
  episodeDate: ISODate;
  gaAtEpisodeWeeks?: number;
  gaAtEpisodeDays?: number;
  status: 'pending' | 'in_progress' | 'technically_reviewed' | 'authorized' | 'amended' | 'cancelled';
  // Clinical risk fields are intentionally ABSENT from this type. They are disabled
  // per CLINICAL_VALIDATION.md until approved algorithms are supplied.
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// Biomarkers: configurable. Default markers seeded but laboratory may add.
export interface Biomarker {
  id: ID;
  key: string; // e.g. 'papp_a', 'free_beta_hcg'
  name: string;
  shortName: string;
  unit: string;
  specimenType: SampleType;
  defaultAssayId?: ID;
  active: boolean;
  category: 'first_trimester' | 'second_trimester' | 'both' | 'qc' | 'other';
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface LaboratoryResult {
  id: ID;
  sampleId: ID;
  episodeId?: ID;
  biomarkerId: ID;
  measuredValue: number;
  unit: string;
  // Reference used at time of measurement (snapshot for reproducibility).
  referenceMedianId?: ID;
  referenceMedianValue?: number;
  // Raw ratio = measured / referenceMedian. NOT clinically corrected MoM.
  rawRatio?: number;
  // Audit of authorization
  technicalReviewedBy?: ID;
  technicalReviewedAt?: ISODateTime;
  authorizedBy?: ID;
  authorizedAt?: ISODateTime;
  // Amendment history (IDs of prior authorized result versions preserved).
  previousAuthorizedResultIds: ID[];
  amended: boolean;
  status: 'entered' | 'technically_reviewed' | 'authorized' | 'amended';
  notes?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface ReferenceDataset {
  id: ID;
  name: string;
  markerId: ID;
  unit: string;
  population?: string;
  pregnancyType?: PregnancyType;
  fetalCount?: FetalCount;
  instrumentId?: ID;
  assayId?: ID;
  specimen: SampleType;
  source: string; // citation / provenance
  validationEvidence: string;
  reviewer?: string;
  approvalStatus: 'draft' | 'approved' | 'rejected' | 'retired';
  approvalDate?: ISODate;
  effectiveFrom?: ISODate;
  effectiveTo?: ISODate;
  version: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// Medians are gestational-age-specific.
export interface ReferenceMedian {
  id: ID;
  datasetId: ID;
  markerId: ID;
  // Matching keys (denormalized for fast indexed matching).
  unit: string;
  pregnancyType?: PregnancyType;
  fetalCount?: FetalCount;
  instrumentId?: ID;
  assayId?: ID;
  specimen: SampleType;
  // Gestational age expressed as completed days (0-280 typical range).
  gaDays: number;
  medianValue: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface CorrectionFactor {
  id: ID;
  name: string;
  markerId?: ID;
  factorType: 'weight' | 'smoking' | 'diabetes' | 'ivf' | 'population' | 'other';
  // Factor is INACTIVE by default until validated.
  active: boolean;
  source: string;
  validationEvidence: string;
  reviewer?: string;
  approvalStatus: 'draft' | 'approved' | 'rejected' | 'retired';
  approvalDate?: ISODate;
  effectiveFrom?: ISODate;
  effectiveTo?: ISODate;
  // Free-form parameters kept opaque; clinical engine never applies them automatically.
  parametersJson: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type QCControlLevel = 'low' | 'normal' | 'high';

export interface QCControl {
  id: ID;
  name: string;
  markerId: ID;
  level: QCControlLevel;
  targetMean: number;
  standardDeviation: number;
  unit: string;
  lotNumber?: string;
  active: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface QCObservation {
  id: ID;
  controlId: ID;
  markerId: ID;
  observedValue: number;
  unit: string;
  observationDate: ISODateTime;
  instrumentId?: ID;
  reagentLotId?: ID;
  operatorId?: ID;
  // Westgard evaluation result
  evaluation: 'accept' | 'reject' | 'review';
  violatedRules: string[];
  notes?: string;
  createdAt: ISODateTime;
}

export interface Instrument {
  id: ID;
  name: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  active: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Assay {
  id: ID;
  name: string;
  markerId?: ID;
  method?: string;
  manufacturer?: string;
  active: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface ReagentLot {
  id: ID;
  assayId?: ID;
  lotNumber: string;
  receivedDate?: ISODate;
  expiryDate?: ISODate;
  active: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface ReportRecord {
  id: ID;
  episodeId?: ID;
  sampleId?: ID;
  patientId?: ID;
  pregnancyId?: ID;
  reportType: 'screening' | 'qc' | 'audit' | 'summary';
  title: string;
  generatedAt: ISODateTime;
  generatedBy?: ID;
  // The rendered HTML/PDF payload is stored encrypted.
  payloadRef: string; // internal key name
  status: 'generated' | 'void';
  notes?: string;
}

export type UserRole = 'administrator' | 'technologist' | 'reviewer' | 'readonly';

export interface User {
  id: ID;
  username: string;
  displayName: string;
  role: UserRole;
  // Stored as PBKDF2-derived verifier (salt + hash). Never plaintext password.
  passwordSalt: string; // hex
  passwordVerifier: string; // hex
  active: boolean;
  lastLoginAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Setting {
  key: string;
  value: string; // JSON-encoded value
  updatedAt: ISODateTime;
}

export type AuditCategory =
  | 'auth'
  | 'patient'
  | 'pregnancy'
  | 'sample'
  | 'screening'
  | 'result'
  | 'reference'
  | 'correction'
  | 'qc'
  | 'report'
  | 'backup'
  | 'settings'
  | 'user';

export interface AuditEvent {
  id: ID;
  category: AuditCategory;
  action: string;
  actorId?: ID;
  actorUsername?: string;
  entityType: string;
  entityId?: ID;
  // Encrypted summary of what changed (may include patient context).
  summary: string;
  severity: 'info' | 'warning' | 'error';
  createdAt: ISODateTime;
}

// Backup envelope (the on-disk .msrb file is JSON of this shape).
export interface BackupEnvelope {
  format: 'm-screen-r-backup';
  version: 1;
  exportedAt: ISODateTime;
  schemaVersion: number;
  // PBKDF2 parameters used for the master key.
  kdf: {
    algorithm: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string; // hex
  };
  // AES-256-GCM ciphertext of the JSON-serialized payload.
  ciphertext: string; // base64
  iv: string; // base64
  // SHA-256 of the decrypted payload (integrity check after restore).
  payloadHash: string; // hex
  recordCount: {
    patients: number;
    pregnancies: number;
    samples: number;
    episodes: number;
    results: number;
  };
}
