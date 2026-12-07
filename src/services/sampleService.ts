// Sample / laboratory service.
// Accession numbers must be unique. Results preserve previous authorized
// versions on amendment.
import { getDB } from '@/database/db';
import { putEncrypted, getEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import { uid, nowISO } from '@/utils/id';
import { audit } from './auditService';
import type { Sample, SampleType, SampleStatus } from '@/types/domain';

export class SampleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SampleValidationError';
  }
}

export interface SampleInput {
  pregnancyId: string;
  patientId: string;
  accessionNumber: string;
  sampleType: SampleType;
  collectionDate: string;
  receivedDate?: string;
  status?: SampleStatus;
  rejectionReason?: string;
  repeatFlag?: boolean;
  dilutionFlag?: boolean;
  instrumentId?: string;
  assayId?: string;
  reagentLotId?: string;
  operatorId?: string;
  notes?: string;
}

function projector(s: Sample): Record<string, string | number | boolean> {
  return {
    accessionNumber: s.accessionNumber,
    patientId: s.patientId,
    pregnancyId: s.pregnancyId,
    status: s.status,
  };
}

export async function registerSample(
  input: SampleInput,
  actor?: { id?: string; username?: string },
): Promise<Sample> {
  if (!input.pregnancyId) throw new SampleValidationError('Pregnancy ID is required.');
  if (!input.patientId) throw new SampleValidationError('Patient ID is required.');
  if (!input.accessionNumber || input.accessionNumber.trim().length < 2) {
    throw new SampleValidationError('Accession number is required (min 2 chars).');
  }
  if (!input.collectionDate) throw new SampleValidationError('Collection date is required.');
  // Accession uniqueness
  const all = await getAllEncrypted<Sample>(getDB().samples);
  if (all.some((s) => s.accessionNumber === input.accessionNumber)) {
    throw new SampleValidationError('Accession number already exists.');
  }
  const now = nowISO();
  const sample: Sample = {
    id: uid('spl'),
    pregnancyId: input.pregnancyId,
    patientId: input.patientId,
    accessionNumber: input.accessionNumber.trim(),
    sampleType: input.sampleType,
    collectionDate: input.collectionDate,
    receivedDate: input.receivedDate,
    status: input.status ?? 'registered',
    rejectionReason: input.rejectionReason,
    repeatFlag: input.repeatFlag,
    dilutionFlag: input.dilutionFlag,
    instrumentId: input.instrumentId,
    assayId: input.assayId,
    reagentLotId: input.reagentLotId,
    operatorId: input.operatorId,
    notes: input.notes,
    createdAt: now,
    updatedAt: now,
  };
  await putEncrypted(getDB().samples, sample.id, sample, projector);
  await audit('sample', 'register', `Registered sample accession=${sample.accessionNumber}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'sample',
    entityId: sample.id,
  });
  return sample;
}

export async function getSample(id: string): Promise<Sample | undefined> {
  return getEncrypted<Sample>(getDB().samples, id);
}

export async function getSampleByAccession(accession: string): Promise<Sample | undefined> {
  const all = await getAllEncrypted<Sample>(getDB().samples);
  return all.find((s) => s.accessionNumber === accession);
}

export async function listSamples(opts: {
  patientId?: string;
  pregnancyId?: string;
  status?: SampleStatus;
} = {}): Promise<Sample[]> {
  const all = await getAllEncrypted<Sample>(getDB().samples);
  return all
    .filter((s) => {
      if (opts.patientId && s.patientId !== opts.patientId) return false;
      if (opts.pregnancyId && s.pregnancyId !== opts.pregnancyId) return false;
      if (opts.status && s.status !== opts.status) return false;
      return true;
    })
    .sort((a, b) => (a.collectionDate < b.collectionDate ? 1 : -1));
}

export async function updateSampleStatus(
  id: string,
  status: SampleStatus,
  opts: { rejectionReason?: string; operatorId?: string } = {},
  actor?: { id?: string; username?: string },
): Promise<Sample> {
  const s = await getSample(id);
  if (!s) throw new SampleValidationError('Sample not found.');
  s.status = status;
  if (status === 'rejected' && opts.rejectionReason) s.rejectionReason = opts.rejectionReason;
  if (opts.operatorId) s.operatorId = opts.operatorId;
  s.updatedAt = nowISO();
  await putEncrypted(getDB().samples, id, s, projector);
  await audit('sample', 'status', `Sample ${s.accessionNumber} → ${status}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'sample',
    entityId: id,
  });
  return s;
}
