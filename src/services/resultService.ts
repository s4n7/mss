// Laboratory result service with technical review, authorization, amendment.
// Raw ratio is computed when a reference median is supplied. Clinical corrections
// are NEVER applied automatically (see clinicalEngine).
import { getDB } from '@/database/db';
import { putEncrypted, getEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import { uid, nowISO } from '@/utils/id';
import { computeRawRatio } from '@/domain/clinicalEngine';
import { audit } from './auditService';
import type { LaboratoryResult } from '@/types/domain';

export interface ResultInput {
  sampleId: string;
  episodeId?: string;
  biomarkerId: string;
  measuredValue: number;
  unit: string;
  referenceMedianId?: string;
  referenceMedianValue?: number;
  notes?: string;
}

function projector(r: LaboratoryResult): Record<string, string | number | boolean> {
  return {
    sampleId: r.sampleId,
    episodeId: r.episodeId ?? '',
    biomarkerId: r.biomarkerId,
    status: r.status,
  };
}

export async function enterResult(
  input: ResultInput,
  actor?: { id?: string; username?: string },
): Promise<LaboratoryResult> {
  if (!input.sampleId) throw new Error('Sample ID is required.');
  if (!input.biomarkerId) throw new Error('Biomarker ID is required.');
  if (!Number.isFinite(input.measuredValue)) throw new Error('Measured value must be a finite number.');
  if (input.measuredValue < 0) throw new Error('Measured value cannot be negative.');
  if (!input.unit) throw new Error('Unit is required.');

  let rawRatio: number | undefined;
  if (input.referenceMedianValue != null) {
    const r = computeRawRatio({
      measuredValue: input.measuredValue,
      referenceMedian: input.referenceMedianValue,
    });
    if (r) rawRatio = r.rawRatio;
  }
  const now = nowISO();
  const result: LaboratoryResult = {
    id: uid('res'),
    sampleId: input.sampleId,
    episodeId: input.episodeId,
    biomarkerId: input.biomarkerId,
    measuredValue: input.measuredValue,
    unit: input.unit,
    referenceMedianId: input.referenceMedianId,
    referenceMedianValue: input.referenceMedianValue,
    rawRatio,
    previousAuthorizedResultIds: [],
    amended: false,
    status: 'entered',
    notes: input.notes,
    createdAt: now,
    updatedAt: now,
  };
  await putEncrypted(getDB().results, result.id, result, projector);
  await audit('result', 'enter', `Entered result for sample ${input.sampleId}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'result',
    entityId: result.id,
  });
  return result;
}

export async function getResult(id: string): Promise<LaboratoryResult | undefined> {
  return getEncrypted<LaboratoryResult>(getDB().results, id);
}

export async function listResultsForSample(sampleId: string): Promise<LaboratoryResult[]> {
  const all = await getAllEncrypted<LaboratoryResult>(getDB().results);
  return all.filter((r) => r.sampleId === sampleId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function listResultsForEpisode(episodeId: string): Promise<LaboratoryResult[]> {
  const all = await getAllEncrypted<LaboratoryResult>(getDB().results);
  return all.filter((r) => r.episodeId === episodeId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function technicalReview(
  id: string,
  reviewerId: string,
  actor?: { id?: string; username?: string },
): Promise<LaboratoryResult> {
  const r = await getResult(id);
  if (!r) throw new Error('Result not found.');
  if (r.status !== 'entered') throw new Error('Only entered results can be technically reviewed.');
  r.status = 'technically_reviewed';
  r.technicalReviewedBy = reviewerId;
  r.technicalReviewedAt = nowISO();
  r.updatedAt = nowISO();
  await putEncrypted(getDB().results, id, r, projector);
  await audit('result', 'technical_review', `Technically reviewed result ${id}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'result',
    entityId: id,
  });
  return r;
}

export async function authorize(
  id: string,
  authorizerId: string,
  actor?: { id?: string; username?: string },
): Promise<LaboratoryResult> {
  const r = await getResult(id);
  if (!r) throw new Error('Result not found.');
  if (r.status !== 'technically_reviewed') {
    throw new Error('Only technically-reviewed results can be authorized.');
  }
  r.status = 'authorized';
  r.authorizedBy = authorizerId;
  r.authorizedAt = nowISO();
  r.updatedAt = nowISO();
  await putEncrypted(getDB().results, id, r, projector);
  await audit('result', 'authorize', `Authorized result ${id}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'result',
    entityId: id,
  });
  return r;
}

/**
 * Amend an authorized result. Creates a NEW result record, preserving the
 * previous authorized version's ID in previousAuthorizedResultIds.
 */
export async function amendResult(
  id: string,
  patch: { measuredValue?: number; notes?: string; referenceMedianValue?: number; referenceMedianId?: string },
  authorizerId: string,
  actor?: { id?: string; username?: string },
): Promise<LaboratoryResult> {
  const old = await getResult(id);
  if (!old) throw new Error('Result not found.');
  if (old.status !== 'authorized') throw new Error('Only authorized results can be amended.');
  // Mark old as amended (preserve it).
  old.amended = true;
  old.updatedAt = nowISO();
  await putEncrypted(getDB().results, old.id, old, projector);

  const newMeasured = patch.measuredValue ?? old.measuredValue;
  const newRefMedian = patch.referenceMedianValue ?? old.referenceMedianValue;
  let rawRatio: number | undefined;
  if (newRefMedian != null) {
    const r = computeRawRatio({ measuredValue: newMeasured, referenceMedian: newRefMedian });
    if (r) rawRatio = r.rawRatio;
  }
  const now = nowISO();
  const amended: LaboratoryResult = {
    ...old,
    id: uid('res'),
    measuredValue: newMeasured,
    referenceMedianValue: newRefMedian,
    referenceMedianId: patch.referenceMedianId ?? old.referenceMedianId,
    rawRatio,
    notes: patch.notes ?? old.notes,
    previousAuthorizedResultIds: [...old.previousAuthorizedResultIds, old.id],
    amended: false,
    status: 'authorized',
    authorizedBy: authorizerId,
    authorizedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  await putEncrypted(getDB().results, amended.id, amended, projector);
  await audit('result', 'amend', `Amended result ${id} → ${amended.id}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'result',
    entityId: amended.id,
  });
  return amended;
}
