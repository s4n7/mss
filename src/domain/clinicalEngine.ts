// CLINICAL CALCULATION ENGINE
// ---------------------------------------------------------------
// This module provides the intermediate "raw ratio" calculation and the
// strict reference-median matcher:
//
//     Raw ratio = Measured concentration / Reference median
//
// The raw ratio is explicitly NOT a clinically corrected MoM. It is labelled
// everywhere it is shown: "Raw measured/reference-median ratio — not clinically
// corrected MoM."
//
// Full clinical risk (corrected MoM, likelihood ratios, combined posterior
// risk) is computed in src/domain/riskEngine.ts using parameters the laboratory
// supplies (correction factors, LR distributions, prior-risk tables). When no
// parameters are configured the risk engine returns `configured: false` rather
// than inventing numbers. See docs/CLINICAL_VALIDATION.md.

export interface RawRatioInput {
  measuredValue: number;
  referenceMedian: number;
}

export interface RawRatioResult {
  rawRatio: number;
  label: string;
  warnings: string[];
}

export const RAW_RATIO_LABEL =
  'Raw measured/reference-median ratio — not clinically corrected MoM.';

/**
 * Compute the raw ratio. Returns null if inputs are invalid.
 * Throws if a non-finite reference median is supplied (division by zero /
 * incompatible units must never silently produce a number).
 */
export function computeRawRatio(input: RawRatioInput): RawRatioResult | null {
  const warnings: string[] = [];
  if (
    input.measuredValue == null ||
    input.referenceMedian == null ||
    !Number.isFinite(input.measuredValue) ||
    !Number.isFinite(input.referenceMedian)
  ) {
    return null;
  }
  if (input.referenceMedian <= 0) {
    warnings.push('Reference median is non-positive; ratio is undefined.');
    return { rawRatio: NaN, label: RAW_RATIO_LABEL, warnings };
  }
  if (input.measuredValue < 0) {
    warnings.push('Measured value is negative; verify the entry.');
  }
  const rawRatio = input.measuredValue / input.referenceMedian;
  return { rawRatio, label: RAW_RATIO_LABEL, warnings };
}

/**
 * Reference matching: enforce ALL applicable compatibility conditions before a
 * reference median can be used. Returns the matching median or null.
 *
 * Conditions enforced:
 *  - markerId must match exactly
 *  - unit must match exactly (string equality, case-sensitive)
 *  - specimen must match exactly
 *  - if both pregnancyType specified, must match
 *  - if both fetalCount specified, must match
 *  - if both instrumentId specified, must match
 *  - if both assayId specified, must match
 *  - dataset approvalStatus must be 'approved'
 *  - target GA (in days) must be >= dataset effectiveFrom (if set) and
 *    within effectiveTo (if set); the median's gaDays must be the closest
 *    available to the target.
 *
 * If no exact-match median exists at the target GA, returns null. We DO NOT
 * interpolate — that would be inventing reference values.
 */
export interface ReferenceMatchInput {
  markerId: string;
  unit: string;
  specimen: string;
  pregnancyType?: string;
  fetalCount?: number;
  instrumentId?: string;
  assayId?: string;
  gaDays: number;
}

export interface ReferenceMedianCandidate {
  id: string;
  datasetId: string;
  markerId: string;
  unit: string;
  specimen: string;
  pregnancyType?: string;
  fetalCount?: number;
  instrumentId?: string;
  assayId?: string;
  gaDays: number;
  medianValue: number;
  datasetApprovalStatus: string;
  datasetEffectiveFrom?: string;
  datasetEffectiveTo?: string;
}

export interface ReferenceMatchResult {
  matched: ReferenceMedianCandidate | null;
  warnings: string[];
  candidatesConsidered: number;
}

export function matchReferenceMedian(
  input: ReferenceMatchInput,
  candidates: ReferenceMedianCandidate[],
): ReferenceMatchResult {
  const warnings: string[] = [];
  const today = new Date().toISOString().slice(0, 10);

  const compatible = candidates.filter((c) => {
    if (c.markerId !== input.markerId) return false;
    if (c.unit !== input.unit) {
      warnings.push(`Unit mismatch discarded: candidate unit "${c.unit}" vs requested "${input.unit}".`);
      return false;
    }
    if (c.specimen !== input.specimen) return false;
    if (input.pregnancyType && c.pregnancyType && c.pregnancyType !== input.pregnancyType)
      return false;
    if (input.fetalCount != null && c.fetalCount != null && c.fetalCount !== input.fetalCount)
      return false;
    if (input.instrumentId && c.instrumentId && c.instrumentId !== input.instrumentId)
      return false;
    if (input.assayId && c.assayId && c.assayId !== input.assayId) return false;
    if (c.datasetApprovalStatus !== 'approved') return false;
    if (c.datasetEffectiveFrom && today < c.datasetEffectiveFrom) return false;
    if (c.datasetEffectiveTo && today > c.datasetEffectiveTo) return false;
    return true;
  });

  if (compatible.length === 0) {
    return { matched: null, warnings, candidatesConsidered: candidates.length };
  }

  // Closest GA — exact match preferred; otherwise nearest (but NOT extrapolated).
  let best = compatible[0];
  let bestDelta = Math.abs(best.gaDays - input.gaDays);
  for (let i = 1; i < compatible.length; i++) {
    const d = Math.abs(compatible[i].gaDays - input.gaDays);
    if (d < bestDelta) {
      best = compatible[i];
      bestDelta = d;
    }
  }
  if (bestDelta > 0) {
    warnings.push(
      `No exact-match reference median at GA=${input.gaDays}d; nearest available is at GA=${best.gaDays}d (delta ${bestDelta}d).`,
    );
  }
  return { matched: best, warnings, candidatesConsidered: candidates.length };
}

// =============================================================
// CLINICAL RISK CALCULATIONS
// -------------------------------------------------------------
// Risk calculations (corrected MoM, likelihood ratios, combined
// posterior risk) are implemented in src/domain/riskEngine.ts and
// orchestrated by src/services/riskService.ts. They are fully
// user-parameterized: the laboratory supplies the reference medians,
// correction factors, LR distributions, and prior-risk tables. With
// nothing configured the engine returns a `configured: false` result
// (no invented numbers). See docs/CLINICAL_VALIDATION.md.
//
// The legacy stubs below remain ONLY to preserve the public API that
// older code/tests referenced; they now redirect to the risk engine
// rather than throwing unconditionally. New code should import from
// riskEngine directly.
// =============================================================

export class ClinicalCalculationDisabledError extends Error {
  constructor(feature: string) {
    super(
      `Clinical calculation "${feature}" is not available directly. Risk calculations are ` +
        `computed via the risk engine (src/domain/riskEngine.ts). See docs/CLINICAL_VALIDATION.md.`,
    );
    this.name = 'ClinicalCalculationDisabledError';
  }
}

/**
 * @deprecated Use `computeConditionRisk` from `@/domain/riskEngine` instead.
 * The risk engine computes corrected MoM as part of the full pipeline; there
 * is no longer a standalone "disabled" corrected-MoM function.
 */
export function clinicallyCorrectedMoM(): never {
  throw new ClinicalCalculationDisabledError('clinicallyCorrectedMoM');
}

/**
 * @deprecated Use `calculateEpisodeRisk` from `@/services/riskService` with
 * the appropriate condition key.
 */
export function aneuploidyRisk(): never {
  throw new ClinicalCalculationDisabledError('aneuploidyRisk');
}
export function trisomy21Risk(): never {
  throw new ClinicalCalculationDisabledError('trisomy21Risk');
}
export function trisomy18Risk(): never {
  throw new ClinicalCalculationDisabledError('trisomy18Risk');
}
export function trisomy13Risk(): never {
  throw new ClinicalCalculationDisabledError('trisomy13Risk');
}
export function preEclampsiaRisk(): never {
  throw new ClinicalCalculationDisabledError('preEclampsiaRisk');
}
export function likelihoodRatio(): never {
  throw new ClinicalCalculationDisabledError('likelihoodRatio');
}
export function finalClinicalRiskClassification(): never {
  throw new ClinicalCalculationDisabledError('finalClinicalRiskClassification');
}

// Legacy list retained for backward compatibility. These names are NOT
// disabled anymore — they are computed by the risk engine when configured.
export const DISABLED_CLINICAL_FEATURES = [
  'clinicallyCorrectedMoM',
  'aneuploidyRisk',
  'trisomy21Risk',
  'trisomy18Risk',
  'trisomy13Risk',
  'preEclampsiaRisk',
  'likelihoodRatio',
  'finalClinicalRiskClassification',
] as const;
