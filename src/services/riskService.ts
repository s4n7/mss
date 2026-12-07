// Risk orchestration service: gather results + pregnancy context + risk
// configuration, run the engine, persist the calculation.
import { getDB } from '@/database/db';
import { getEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import { computeConditionRisk, ALL_CONDITIONS } from '@/domain/riskEngine';
import {
  listLRDistributions, getActivePriorRiskTable, listCorrectionFactorParams,
  saveRiskCalculation, type RiskCalculationRecord,
} from './riskConfigService';
import { listResultsForEpisode, listResultsForSample } from './resultService';
import { findReferenceMedian } from './configService';
import { gestationalAgeDays } from '@/utils/gestationalAge';
import { maternalAgeAtLmp } from '@/utils/maternal';
import type { ConditionRiskResult, ConditionKey, RiskCalculationInput } from '@/types/risk';
import type { ScreeningEpisode, Pregnancy, Patient, Sample } from '@/types/domain';
import { audit } from './auditService';

export interface EpisodeRiskRequest {
  episodeId: string;
  conditions: ConditionKey[];
}

export interface EpisodeRiskResult {
  episodeId: string;
  results: ConditionRiskResult[];
}

/**
 * Compute risk for one or more conditions for an episode.
 * Pulls all configured reference medians, correction factors, LR distributions,
 * and prior-risk tables from local storage. If any required input is missing
 * for a condition, that condition's result is `configured: false`.
 */
export async function calculateEpisodeRisk(
  req: EpisodeRiskRequest,
  actor?: { id?: string; username?: string },
): Promise<EpisodeRiskResult> {
  const episode = await getEncrypted<ScreeningEpisode>(getDB().episodes, req.episodeId);
  if (!episode) throw new Error('Episode not found.');
  const pregnancy = episode.pregnancyId ? await getEncrypted<Pregnancy>(getDB().pregnancies, episode.pregnancyId) : undefined;
  const patient = episode.patientId ? await getEncrypted<Patient>(getDB().patients, episode.patientId) : undefined;
  const sample = episode.sampleId ? await getEncrypted<Sample>(getDB().samples, episode.sampleId) : undefined;

  // Gestational age at the episode date (in days).
  let gaDays: number | undefined;
  if (pregnancy && episode.episodeDate) {
    const d = gestationalAgeDays(pregnancy, episode.episodeDate);
    if (d != null) gaDays = d;
  }
  // Maternal age at LMP.
  let maternalAge: number | undefined;
  if (patient?.dateOfBirth && pregnancy?.lmpDate) {
    maternalAge = maternalAgeAtLmp(patient.dateOfBirth, pregnancy.lmpDate);
  } else if (pregnancy?.maternalAgeAtLmp != null) {
    maternalAge = pregnancy.maternalAgeAtLmp;
  }

  // Results for the episode's sample (results may be linked to the sample
  // rather than the episode, so we query by sampleId).
  const results = sample
    ? await listResultsForSample(sample.id)
    : await listResultsForEpisode(episode.id);
  // Active correction factors.
  const correctionFactors = (await listCorrectionFactorParams()).filter((f) => f.active);
  // All LR distributions.
  const lrDistributions = await listLRDistributions();

  const out: ConditionRiskResult[] = [];

  for (const condition of (req.conditions.length ? req.conditions : ALL_CONDITIONS)) {
    // Pick the markers that have both a result and an LR distribution for this condition.
    const markerIdsWithLR = new Set(
      lrDistributions.filter((d) => d.condition === condition && d.active).map((d) => d.markerId),
    );
    const relevantResults = results.filter((r) => markerIdsWithLR.has(r.biomarkerId));
    if (relevantResults.length === 0) {
      // No usable markers for this condition → unconfigured.
      out.push({
        condition,
        configured: false,
        priorRisk: null, priorOdds: null, combinedLr: null, posteriorOdds: null,
        posteriorRisk: null, riskRatio: null, markers: [],
        warnings: ['No active LR distributions for any measured marker on this condition.'],
        computedAt: new Date().toISOString(),
      });
      continue;
    }

    // Match reference medians for each result.
    const measurements: RiskCalculationInput['measurements'] = [];
    for (const r of relevantResults) {
      let refMedian = r.referenceMedianValue ?? null;
      if (refMedian == null && sample && gaDays != null) {
        // Try to match at runtime.
        const m = await findReferenceMedian({
          markerId: r.biomarkerId, unit: r.unit, specimen: sample.sampleType, gaDays,
        });
        refMedian = m.median?.medianValue ?? null;
      }
      measurements.push({
        markerId: r.biomarkerId,
        measuredValue: r.measuredValue,
        unit: r.unit,
        referenceMedian: refMedian,
      });
    }

    const priorTable = await getActivePriorRiskTable(condition);
    const input: RiskCalculationInput = {
      protocolId: '',
      condition,
      markerIds: relevantResults.map((r) => r.biomarkerId),
      measurements,
      context: {
        maternalAge,
        gaDays,
        weightKg: pregnancy?.weightKg,
        smoking: pregnancy?.smokingStatus === 'current',
        diabetes: pregnancy?.diabetesStatus != null && pregnancy.diabetesStatus !== 'none',
        ivf: pregnancy?.ivfStatus === true,
        pregnancyType: pregnancy?.pregnancyType,
        fetalCount: pregnancy?.fetalCount,
      },
    };
    const result = computeConditionRisk(input, {
      correctionFactors,
      lrDistributions,
      priorRiskTable: priorTable,
    });
    out.push(result);

    // Persist the calculation (encrypted).
    const rec: Omit<RiskCalculationRecord, 'id' | 'createdAt'> = {
      episodeId: episode.id,
      patientId: episode.patientId,
      pregnancyId: episode.pregnancyId,
      sampleId: episode.sampleId,
      condition,
      result,
    };
    await saveRiskCalculation(rec);
  }

  await audit('screening', 'risk_calc', `Computed risk for episode ${episode.id} (${out.length} conditions)`, {
    actorId: actor?.id, actorUsername: actor?.username, entityType: 'screening', entityId: episode.id,
  });
  return { episodeId: episode.id, results: out };
}

export async function listEpisodeRiskCalculations(episodeId: string): Promise<RiskCalculationRecord[]> {
  const all = await getAllEncrypted<RiskCalculationRecord>(getDB().riskCalculations);
  return all.filter((r) => r.episodeId === episodeId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/** Get the latest stored risk result per condition for an episode. */
export async function latestRiskForEpisode(episodeId: string): Promise<ConditionRiskResult[]> {
  const recs = await listEpisodeRiskCalculations(episodeId);
  const byCondition = new Map<ConditionKey, RiskCalculationRecord>();
  for (const r of recs) {
    const existing = byCondition.get(r.condition);
    if (!existing || r.createdAt > existing.createdAt) byCondition.set(r.condition, r);
  }
  return [...byCondition.values()].map((r) => r.result);
}
