// Pregnancy service. Multiple pregnancies per patient. Gestational-age source
// is NEVER silently replaced — explicit approval required.
import { getDB } from '@/database/db';
import { putEncrypted, getEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import { uid, nowISO } from '@/utils/id';
import { computeBMI } from '@/utils/maternal';
import { audit } from './auditService';
import type { Pregnancy, GestationalAgeSource, PregnancyType, ConceptionMethod } from '@/types/domain';

export interface PregnancyInput {
  patientId: string;
  maternalAgeAtLmp?: number;
  weightKg?: number;
  heightCm?: number;
  smokingStatus?: Pregnancy['smokingStatus'];
  diabetesStatus?: Pregnancy['diabetesStatus'];
  ivfStatus?: boolean;
  conceptionMethod?: ConceptionMethod;
  previousPregnancyHistory?: string;
  clinicalHistory?: string;
  lmpDate?: string;
  edd?: string;
  ultrasoundDate?: string;
  crlMm?: number;
  bpdMm?: number;
  gaSource: GestationalAgeSource;
  gaApproved?: boolean;
  gaWeeks?: number;
  gaDays?: number;
  pregnancyType: PregnancyType;
  fetalCount: number;
}

function projector(p: Pregnancy): Record<string, string | number | boolean> {
  return {
    patientId: p.patientId,
    gaSource: p.gaSource,
  };
}

export async function createPregnancy(
  input: PregnancyInput,
  actor?: { id?: string; username?: string },
): Promise<Pregnancy> {
  if (!input.patientId) throw new Error('Patient ID is required.');
  if (input.fetalCount < 1) throw new Error('Fetal count must be >= 1.');
  const now = nowISO();
  const bmi = computeBMI(input.weightKg, input.heightCm);
  const pregnancy: Pregnancy = {
    id: uid('preg'),
    patientId: input.patientId,
    maternalAgeAtLmp: input.maternalAgeAtLmp,
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    bmi,
    smokingStatus: input.smokingStatus,
    diabetesStatus: input.diabetesStatus,
    ivfStatus: input.ivfStatus,
    conceptionMethod: input.conceptionMethod,
    previousPregnancyHistory: input.previousPregnancyHistory,
    clinicalHistory: input.clinicalHistory,
    lmpDate: input.lmpDate,
    edd: input.edd,
    ultrasoundDate: input.ultrasoundDate,
    crlMm: input.crlMm,
    bpdMm: input.bpdMm,
    gaSource: input.gaSource,
    gaApproved: input.gaApproved ?? false,
    gaWeeks: input.gaWeeks,
    gaDays: input.gaDays,
    pregnancyType: input.pregnancyType,
    fetalCount: input.fetalCount,
    createdAt: now,
    updatedAt: now,
  };
  await putEncrypted(getDB().pregnancies, pregnancy.id, pregnancy, projector);
  await audit('pregnancy', 'create', `Created pregnancy for patient ${pregnancy.patientId}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'pregnancy',
    entityId: pregnancy.id,
  });
  return pregnancy;
}

export async function getPregnancy(id: string): Promise<Pregnancy | undefined> {
  return getEncrypted<Pregnancy>(getDB().pregnancies, id);
}

export async function listPregnanciesForPatient(patientId: string): Promise<Pregnancy[]> {
  const all = await getAllEncrypted<Pregnancy>(getDB().pregnancies);
  return all
    .filter((p) => p.patientId === patientId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function updatePregnancy(
  id: string,
  patch: Partial<PregnancyInput>,
  actor?: { id?: string; username?: string },
): Promise<Pregnancy> {
  const existing = await getPregnancy(id);
  if (!existing) throw new Error('Pregnancy not found.');
  // CRITICAL: never silently change the gestational-age source.
  if (patch.gaSource && patch.gaSource !== existing.gaSource) {
    if (!patch.gaApproved) {
      throw new Error(
        'Gestational-age source change requires explicit approval (gaApproved=true).',
      );
    }
  }
  const merged: Pregnancy = {
    ...existing,
    ...patch,
    bmi: computeBMI(patch.weightKg ?? existing.weightKg, patch.heightCm ?? existing.heightCm),
    updatedAt: nowISO(),
  } as Pregnancy;
  await putEncrypted(getDB().pregnancies, id, merged, projector);
  await audit('pregnancy', 'update', `Updated pregnancy ${id}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'pregnancy',
    entityId: id,
  });
  return merged;
}

export async function approveGestationalAge(
  id: string,
  approverId: string,
  actor?: { id?: string; username?: string },
): Promise<Pregnancy> {
  const existing = await getPregnancy(id);
  if (!existing) throw new Error('Pregnancy not found.');
  existing.gaApproved = true;
  existing.gaApprovedBy = approverId;
  existing.gaApprovedAt = nowISO();
  existing.updatedAt = nowISO();
  await putEncrypted(getDB().pregnancies, id, existing, projector);
  await audit('pregnancy', 'approve_ga', `Approved gestational-age source for pregnancy ${id}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'pregnancy',
    entityId: id,
  });
  return existing;
}
