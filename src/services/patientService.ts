// Patient service: registration, validation, search, archive.
// Patient records are encrypted at rest. Only non-identifying index fields
// (MRN prefix-hash, archived flag) are stored unencrypted for queries.
import { getDB } from '@/database/db';
import { putEncrypted, getEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import { uid, nowISO } from '@/utils/id';
import { audit } from './auditService';
import type { Patient } from '@/types/domain';

export class PatientValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PatientValidationError';
  }
}

export interface PatientInput {
  medicalRecordNumber: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  sex?: Patient['sex'];
  phone?: string;
  email?: string;
  addressLine?: string;
  ethnicity?: string;
  notes?: string;
}

function validate(input: PatientInput): void {
  if (!input.medicalRecordNumber || input.medicalRecordNumber.trim().length < 2) {
    throw new PatientValidationError('Medical record number is required (min 2 chars).');
  }
  if (!input.firstName || input.firstName.trim().length < 1) {
    throw new PatientValidationError('First name is required.');
  }
  if (!input.lastName || input.lastName.trim().length < 1) {
    throw new PatientValidationError('Last name is required.');
  }
  if (!input.dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(input.dateOfBirth)) {
    throw new PatientValidationError('Date of birth must be YYYY-MM-DD.');
  }
  const dob = new Date(input.dateOfBirth + 'T00:00:00Z');
  if (isNaN(dob.getTime())) throw new PatientValidationError('Invalid date of birth.');
  if (dob.getTime() > Date.now()) throw new PatientValidationError('Date of birth cannot be in the future.');
}

function projector(p: Patient): Record<string, string | number | boolean> {
  // NOTE: do NOT project the MRN or names here — those are patient-identifying
  // and would leak as plaintext in the denormalized index. Only project the
  // non-identifying `archived` flag (used to filter active vs archived without
  // decryption). MRN uniqueness is enforced by decrypting all records.
  return {
    archived: p.archived,
  };
}

export async function registerPatient(
  input: PatientInput,
  actor?: { id?: string; username?: string },
): Promise<Patient> {
  validate(input);
  // Uniqueness check on MRN (decrypt all — small N; index-only is unsafe as MRN
  // itself may be semi-identifying).
  const all = await getAllEncrypted<Patient>(getDB().patients);
  if (all.some((p) => p.medicalRecordNumber === input.medicalRecordNumber)) {
    throw new PatientValidationError('A patient with this MRN already exists.');
  }
  const now = nowISO();
  const patient: Patient = {
    id: uid('pat'),
    medicalRecordNumber: input.medicalRecordNumber.trim(),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    dateOfBirth: input.dateOfBirth,
    sex: input.sex ?? 'female',
    phone: input.phone,
    email: input.email,
    addressLine: input.addressLine,
    ethnicity: input.ethnicity,
    archived: false,
    notes: input.notes,
    createdAt: now,
    updatedAt: now,
  };
  await putEncrypted(getDB().patients, patient.id, patient, projector);
  await audit('patient', 'register', `Registered patient MRN=${patient.medicalRecordNumber}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'patient',
    entityId: patient.id,
  });
  return patient;
}

export async function getPatient(id: string): Promise<Patient | undefined> {
  return getEncrypted<Patient>(getDB().patients, id);
}

export async function listPatients(includeArchived = false): Promise<Patient[]> {
  const all = await getAllEncrypted<Patient>(getDB().patients);
  return all
    .filter((p) => includeArchived || !p.archived)
    .sort((a, b) => (a.lastName < b.lastName ? -1 : 1));
}

export async function searchPatients(query: string): Promise<Patient[]> {
  const all = await listPatients(false);
  const q = query.trim().toLowerCase();
  if (!q) return all;
  return all.filter(
    (p) =>
      p.lastName.toLowerCase().includes(q) ||
      p.firstName.toLowerCase().includes(q) ||
      p.medicalRecordNumber.toLowerCase().includes(q),
  );
}

export async function updatePatient(
  id: string,
  patch: Partial<PatientInput>,
  actor?: { id?: string; username?: string },
): Promise<Patient> {
  const existing = await getPatient(id);
  if (!existing) throw new PatientValidationError('Patient not found.');
  const merged: Patient = {
    ...existing,
    ...patch,
    updatedAt: nowISO(),
  } as Patient;
  validate({
    medicalRecordNumber: merged.medicalRecordNumber,
    firstName: merged.firstName,
    lastName: merged.lastName,
    dateOfBirth: merged.dateOfBirth,
  });
  // MRN uniqueness (excluding self)
  if (patch.medicalRecordNumber && patch.medicalRecordNumber !== existing.medicalRecordNumber) {
    const all = await getAllEncrypted<Patient>(getDB().patients);
    if (all.some((p) => p.id !== id && p.medicalRecordNumber === merged.medicalRecordNumber)) {
      throw new PatientValidationError('A patient with this MRN already exists.');
    }
  }
  await putEncrypted(getDB().patients, id, merged, projector);
  await audit('patient', 'update', `Updated patient MRN=${merged.medicalRecordNumber}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'patient',
    entityId: id,
  });
  return merged;
}

export async function archivePatient(
  id: string,
  actor?: { id?: string; username?: string },
): Promise<void> {
  const p = await getPatient(id);
  if (!p) throw new PatientValidationError('Patient not found.');
  p.archived = true;
  p.updatedAt = nowISO();
  await putEncrypted(getDB().patients, id, p, projector);
  await audit('patient', 'archive', `Archived patient MRN=${p.medicalRecordNumber}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'patient',
    entityId: id,
  });
}
