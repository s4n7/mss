// Screening episode service.
import { getDB } from '@/database/db';
import { putEncrypted, getEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import { uid, nowISO } from '@/utils/id';
import { audit } from './auditService';
import type { ScreeningEpisode, ScreeningWorkflow } from '@/types/domain';

export interface EpisodeInput {
  pregnancyId: string;
  patientId: string;
  sampleId: string;
  workflow: ScreeningWorkflow;
  episodeDate: string;
  gaAtEpisodeWeeks?: number;
  gaAtEpisodeDays?: number;
}

function projector(e: ScreeningEpisode): Record<string, string | number | boolean> {
  return {
    patientId: e.patientId,
    pregnancyId: e.pregnancyId,
    sampleId: e.sampleId,
    workflow: e.workflow,
    status: e.status,
  };
}

export async function createEpisode(
  input: EpisodeInput,
  actor?: { id?: string; username?: string },
): Promise<ScreeningEpisode> {
  const now = nowISO();
  const ep: ScreeningEpisode = {
    id: uid('epi'),
    pregnancyId: input.pregnancyId,
    patientId: input.patientId,
    sampleId: input.sampleId,
    workflow: input.workflow,
    episodeDate: input.episodeDate,
    gaAtEpisodeWeeks: input.gaAtEpisodeWeeks,
    gaAtEpisodeDays: input.gaAtEpisodeDays,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  await putEncrypted(getDB().episodes, ep.id, ep, projector);
  await audit('screening', 'create', `Created ${ep.workflow} episode`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'screening',
    entityId: ep.id,
  });
  return ep;
}

export async function getEpisode(id: string): Promise<ScreeningEpisode | undefined> {
  return getEncrypted<ScreeningEpisode>(getDB().episodes, id);
}

export async function listEpisodes(opts: {
  patientId?: string;
  pregnancyId?: string;
  status?: ScreeningEpisode['status'];
} = {}): Promise<ScreeningEpisode[]> {
  const all = await getAllEncrypted<ScreeningEpisode>(getDB().episodes);
  return all
    .filter((e) => {
      if (opts.patientId && e.patientId !== opts.patientId) return false;
      if (opts.pregnancyId && e.pregnancyId !== opts.pregnancyId) return false;
      if (opts.status && e.status !== opts.status) return false;
      return true;
    })
    .sort((a, b) => (a.episodeDate < b.episodeDate ? 1 : -1));
}

export async function updateEpisodeStatus(
  id: string,
  status: ScreeningEpisode['status'],
  actor?: { id?: string; username?: string },
): Promise<ScreeningEpisode> {
  const e = await getEpisode(id);
  if (!e) throw new Error('Episode not found.');
  e.status = status;
  e.updatedAt = nowISO();
  await putEncrypted(getDB().episodes, id, e, projector);
  await audit('screening', 'status', `Episode ${id} → ${status}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'screening',
    entityId: id,
  });
  return e;
}
