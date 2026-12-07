// Encrypted backup and restore.
// The backup file (.msrb) is a JSON envelope containing PBKDF2 parameters and
// AES-256-GCM ciphertext of the full database payload.
//
// The backup password is INDEPENDENT of the session vault password. The user
// must remember it — there is NO recovery path. See docs/SECURITY.md.
import { getDB, SCHEMA_VERSION } from '@/database/db';
import {
  deriveKey,
  decryptString,
  randomBytes,
  toHex,
  toBase64,
  fromBase64,
  sha256,
  PBKDF2_ITERATIONS,
  SALT_BYTES,
} from '@/security/crypto';
import type { BackupEnvelope } from '@/types/domain';
import { audit } from './auditService';

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  // Encrypted tables (records already ciphertext in DB; copied as-is).
  encrypted: {
    patients: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
    pregnancies: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
    samples: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
    episodes: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
    results: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
    reports: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
    audit: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
    riskCalculations: Array<{ id: string; blob: string; iv: string; idx?: Record<string, string | number | boolean>; updatedAt: string }>;
  };
  // Plain configuration tables.
  plain: {
    biomarkers: unknown[];
    referenceDatasets: unknown[];
    referenceMedians: unknown[];
    correctionFactors: unknown[];
    qcControls: unknown[];
    qcObservations: unknown[];
    instruments: unknown[];
    assays: unknown[];
    reagentLots: unknown[];
    users: unknown[];
    settings: unknown[];
    lrDistributions: unknown[];
    priorRiskTables: unknown[];
    screeningProtocols: unknown[];
  };
}

async function buildPayload(): Promise<BackupPayload> {
  const db = getDB();
  const now = new Date().toISOString();
  const encrypted = {
    patients: await db.patients.toArray(),
    pregnancies: await db.pregnancies.toArray(),
    samples: await db.samples.toArray(),
    episodes: await db.episodes.toArray(),
    results: await db.results.toArray(),
    reports: await db.reports.toArray(),
    audit: await db.audit.toArray(),
    riskCalculations: await db.riskCalculations.toArray(),
  };
  const plain = {
    biomarkers: await db.biomarkers.toArray(),
    referenceDatasets: await db.referenceDatasets.toArray(),
    referenceMedians: await db.referenceMedians.toArray(),
    correctionFactors: await db.correctionFactors.toArray(),
    qcControls: await db.qcControls.toArray(),
    qcObservations: await db.qcObservations.toArray(),
    instruments: await db.instruments.toArray(),
    assays: await db.assays.toArray(),
    reagentLots: await db.reagentLots.toArray(),
    users: await db.users.toArray(),
    settings: await db.settings.toArray(),
    lrDistributions: await db.lrDistributions.toArray(),
    priorRiskTables: await db.priorRiskTables.toArray(),
    screeningProtocols: await db.screeningProtocols.toArray(),
  };
  return { schemaVersion: SCHEMA_VERSION, exportedAt: now, encrypted, plain };
}

/**
 * Create an encrypted backup. Returns the envelope as a JSON string.
 * The caller writes this to a file the user downloads.
 */
export async function createBackup(
  backupPassword: string,
  actor?: { id?: string; username?: string },
): Promise<string> {
  if (backupPassword.length < 8) {
    throw new Error('Backup password must be at least 8 characters.');
  }
  const payload = await buildPayload();
  const payloadJson = JSON.stringify(payload);
  const payloadHash = await sha256(new TextEncoder().encode(payloadJson));

  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(backupPassword, salt, PBKDF2_ITERATIONS);
  const iv = randomBytes(12);
  // Use encryptString but with our own IV for deterministic envelope shape.
  const { ciphertext } = await encryptWithIv(key, payloadJson, iv);

  const envelope: BackupEnvelope = {
    format: 'm-screen-r-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
    kdf: {
      algorithm: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: toHex(salt),
    },
    ciphertext,
    iv: toBase64(iv),
    payloadHash,
    recordCount: {
      patients: payload.encrypted.patients.length,
      pregnancies: payload.encrypted.pregnancies.length,
      samples: payload.encrypted.samples.length,
      episodes: payload.encrypted.episodes.length,
      results: payload.encrypted.results.length,
    },
  };
  await audit('backup', 'export', `Created encrypted backup (${envelope.recordCount.patients} patients)`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'backup',
    severity: 'warning',
  });
  return JSON.stringify(envelope, null, 2);
}

async function encryptWithIv(key: CryptoKey, plaintext: string, iv: Uint8Array): Promise<{ ciphertext: string }> {
  const subtle = globalThis.crypto.subtle;
  const enc = new TextEncoder();
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext));
  return { ciphertext: toBase64(ct) };
}

export interface RestoreOptions {
  /** If true, refuse to restore when the database already contains records. */
  preventDuplicate: boolean;
}

export interface RestoreResult {
  restored: boolean;
  counts: BackupEnvelope['recordCount'];
  warnings: string[];
}

/**
 * Restore from an encrypted backup envelope.
 *
 * - Verifies the password (decryption fails on wrong password).
 * - Verifies the payload hash for integrity.
 * - Checks schema compatibility.
 * - Refuses to overwrite an existing non-empty database unless preventDuplicate=false.
 */
export async function restoreBackup(
  envelopeJson: string,
  backupPassword: string,
  opts: RestoreOptions = { preventDuplicate: true },
  actor?: { id?: string; username?: string },
): Promise<RestoreResult> {
  const warnings: string[] = [];
  let envelope: BackupEnvelope;
  try {
    envelope = JSON.parse(envelopeJson) as BackupEnvelope;
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  if (envelope.format !== 'm-screen-r-backup') {
    throw new Error('Not an M-Screen R backup file.');
  }
  if (envelope.version !== 1) {
    throw new Error(`Unsupported backup version ${envelope.version}.`);
  }
  if (envelope.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      `Schema mismatch: backup is v${envelope.schemaVersion}, app expects v${SCHEMA_VERSION}. ` +
        `A migration path is required (see docs/DATABASE.md).`,
    );
  }
  // Decrypt.
  const saltHex = envelope.kdf.salt;
  const salt = new Uint8Array(saltHex.length / 2);
  for (let i = 0; i < salt.length; i++) salt[i] = parseInt(saltHex.substr(i * 2, 2), 16);
  const key = await deriveKey(backupPassword, salt, envelope.kdf.iterations);
  const iv = fromBase64(envelope.iv);
  let payloadJson: string;
  try {
    payloadJson = await decryptString(key, { ciphertext: envelope.ciphertext, iv: toBase64(iv) });
  } catch {
    throw new Error('Wrong backup password or corrupted ciphertext.');
  }
  // Integrity check.
  const actualHash = await sha256(new TextEncoder().encode(payloadJson));
  if (actualHash !== envelope.payloadHash) {
    throw new Error('Payload integrity check failed (hash mismatch). Backup may be corrupted.');
  }
  const payload = JSON.parse(payloadJson) as BackupPayload;

  // Duplicate-restore protection.
  if (opts.preventDuplicate) {
    const db = getDB();
    const patientCount = await db.patients.count();
    if (patientCount > 0) {
      throw new Error(
        'Database already contains records. Refusing to restore to prevent duplicates. ' +
          'Clear the database first or pass preventDuplicate=false.',
      );
    }
  }

  const db = getDB();
  await db.transaction(
    'rw',
    [db.patients, db.pregnancies, db.samples, db.episodes, db.results, db.reports, db.audit, db.riskCalculations,
     db.biomarkers, db.referenceDatasets, db.referenceMedians, db.correctionFactors,
     db.qcControls, db.qcObservations, db.instruments, db.assays, db.reagentLots, db.users, db.settings,
     db.lrDistributions, db.priorRiskTables, db.screeningProtocols],
    async () => {
      await db.patients.bulkPut(payload.encrypted.patients as never);
      await db.pregnancies.bulkPut(payload.encrypted.pregnancies as never);
      await db.samples.bulkPut(payload.encrypted.samples as never);
      await db.episodes.bulkPut(payload.encrypted.episodes as never);
      await db.results.bulkPut(payload.encrypted.results as never);
      await db.reports.bulkPut(payload.encrypted.reports as never);
      await db.audit.bulkPut(payload.encrypted.audit as never);
      await db.riskCalculations.bulkPut(payload.encrypted.riskCalculations as never);
      await db.biomarkers.bulkPut(payload.plain.biomarkers as never);
      await db.referenceDatasets.bulkPut(payload.plain.referenceDatasets as never);
      await db.referenceMedians.bulkPut(payload.plain.referenceMedians as never);
      await db.correctionFactors.bulkPut(payload.plain.correctionFactors as never);
      await db.qcControls.bulkPut(payload.plain.qcControls as never);
      await db.qcObservations.bulkPut(payload.plain.qcObservations as never);
      await db.instruments.bulkPut(payload.plain.instruments as never);
      await db.assays.bulkPut(payload.plain.assays as never);
      await db.reagentLots.bulkPut(payload.plain.reagentLots as never);
      await db.users.bulkPut(payload.plain.users as never);
      await db.settings.bulkPut(payload.plain.settings as never);
      await db.lrDistributions.bulkPut(payload.plain.lrDistributions as never);
      await db.priorRiskTables.bulkPut(payload.plain.priorRiskTables as never);
      await db.screeningProtocols.bulkPut(payload.plain.screeningProtocols as never);
    },
  );

  await audit('backup', 'import', `Restored backup (${envelope.recordCount.patients} patients)`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'backup',
    severity: 'warning',
  });
  return { restored: true, counts: envelope.recordCount, warnings };
}

/** Helper used by tests: clear all data (does NOT touch the vault). */
export async function clearAllData(): Promise<void> {
  const db = getDB();
  await db.transaction(
    'rw',
    [db.patients, db.pregnancies, db.samples, db.episodes, db.results, db.reports, db.audit, db.riskCalculations,
     db.biomarkers, db.referenceDatasets, db.referenceMedians, db.correctionFactors,
     db.qcControls, db.qcObservations, db.instruments, db.assays, db.reagentLots, db.users, db.settings,
     db.lrDistributions, db.priorRiskTables, db.screeningProtocols],
    async () => {
      await Promise.all([
        db.patients.clear(), db.pregnancies.clear(), db.samples.clear(), db.episodes.clear(),
        db.results.clear(), db.reports.clear(), db.audit.clear(), db.riskCalculations.clear(),
        db.biomarkers.clear(), db.referenceDatasets.clear(), db.referenceMedians.clear(),
        db.correctionFactors.clear(), db.qcControls.clear(), db.qcObservations.clear(),
        db.instruments.clear(), db.assays.clear(), db.reagentLots.clear(),
        db.users.clear(), db.settings.clear(),
        db.lrDistributions.clear(), db.priorRiskTables.clear(), db.screeningProtocols.clear(),
      ]);
    },
  );
}
