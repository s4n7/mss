// Pure risk calculation engine.
//
// All statistical parameters (correction factors, LR distributions, prior-risk
// tables) are passed in by the caller. The engine performs NO I/O and invents
// NO parameters. If a required input is missing, the affected value is null and
// the condition result is `configured: false`.
//
// Pipeline (per condition):
//   rawRatio = measured / referenceMedian
//   correctedMoM = rawRatio × correctionFactor  (factor = 1 if none active)
//   log10MoM = log10(correctedMoM)
//   LR_marker = f_aff(log10MoM) / f_unaff(log10MoM)   (Gaussian densities)
//   combinedLR = ∏ LR_marker   (markers assumed conditionally independent)
//   priorOdds = priorRisk / (1 - priorRisk)
//   posteriorOdds = priorOdds × combinedLR
//   posteriorRisk = posteriorOdds / (1 + posteriorOdds)
//
// Reference: standard multianalyte serum screening methodology. The user
// supplies the underlying distributions and priors — the engine only does the
// arithmetic. See docs/CLINICAL_VALIDATION.md.

import type {
  CorrectionFactorParams,
  LRDistribution,
  PriorRiskTable,
  MarkerRiskResult,
  ConditionRiskResult,
  RiskCalculationInput,
  ConditionKey,
} from '@/types/risk';

const LN10 = Math.log(10);

/** Standard normal probability density (unnormalized is fine for ratios). */
function normalPdf(x: number, mean: number, sd: number): number {
  if (!(sd > 0) || !Number.isFinite(x) || !Number.isFinite(mean)) return 0;
  const z = (x - mean) / sd;
  return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
}

/** Pick the applicable correction factor for a marker given context. */
export function pickCorrectionFactor(
  markerId: string,
  factors: CorrectionFactorParams[],
  context: { weightKg?: number },
): CorrectionFactorParams | null {
  const active = factors.filter((f) => f.active && f.markerId === markerId);
  if (active.length === 0) return null;
  // Prefer a weight-band match if present.
  if (context.weightKg != null) {
    for (const f of active) {
      if (f.weightBands) {
        const band = f.weightBands.find(
          (b) => context.weightKg! >= b.minKg && context.weightKg! < b.maxKg,
        );
        if (band) return { ...f, factor: band.factor };
      }
    }
  }
  return active[0];
}

/** Apply the correction factor: returns corrected MoM = rawRatio × factor. */
export function applyCorrection(
  rawRatio: number,
  factor: CorrectionFactorParams | null,
): { correctedMoM: number; applied: MarkerRiskResult['correctionApplied'] } {
  if (!factor) return { correctedMoM: rawRatio, applied: null };
  return {
    correctedMoM: rawRatio * factor.factor,
    applied: { factorId: factor.id, name: factor.name, factor: factor.factor },
  };
}

/** Compute the likelihood ratio for one marker from log10(MoM). */
export function computeMarkerLR(
  log10MoM: number,
  dist: LRDistribution | undefined,
): { lr: number | null; warnings: string[] } {
  const warnings: string[] = [];
  if (!dist || !dist.active) {
    warnings.push('No active LR distribution for this marker/condition.');
    return { lr: null, warnings };
  }
  if (
    !Number.isFinite(dist.affectedLog10Sd) ||
    !Number.isFinite(dist.unaffectedLog10Sd) ||
    dist.affectedLog10Sd <= 0 ||
    dist.unaffectedLog10Sd <= 0
  ) {
    warnings.push('LR distribution has non-positive SD.');
    return { lr: null, warnings };
  }
  const fAff = normalPdf(log10MoM, dist.affectedLog10Mean, dist.affectedLog10Sd);
  const fUnaff = normalPdf(log10MoM, dist.unaffectedLog10Mean, dist.unaffectedLog10Sd);
  if (fUnaff <= 0) {
    warnings.push('Unaffected density is zero; LR undefined.');
    return { lr: null, warnings };
  }
  return { lr: fAff / fUnaff, warnings };
}

/** Bilinear interpolation of prior risk over (maternalAge, gaDays). */
export function interpolatePriorRisk(
  age: number,
  gaDays: number,
  table: PriorRiskTable | undefined,
): { risk: number | null; warnings: string[] } {
  const warnings: string[] = [];
  if (!table || !table.active || table.points.length === 0) {
    warnings.push('No active prior-risk table for this condition.');
    return { risk: null, warnings };
  }
  const pts = table.points;
  // Find bounding ages.
  const ages = [...new Set(pts.map((p) => p.maternalAge))].sort((a, b) => a - b);
  const gas = [...new Set(pts.map((p) => p.gaDays))].sort((a, b) => a - b);
  const ageLo = ages.filter((a) => a <= age).pop();
  const ageHi = ages.filter((a) => a >= age).shift();
  const gaLo = gas.filter((g) => g <= gaDays).pop();
  const gaHi = gas.filter((g) => g >= gaDays).shift();
  if (ageLo == null || ageHi == null || gaLo == null || gaHi == null) {
    warnings.push('Prior risk out of table range; no extrapolation.');
    return { risk: null, warnings };
  }
  const get = (a: number, g: number) => pts.find((p) => p.maternalAge === a && p.gaDays === g)?.risk;
  const q11 = get(ageLo, gaLo);
  const q12 = get(ageLo, gaHi);
  const q21 = get(ageHi, gaLo);
  const q22 = get(ageHi, gaHi);
  if (q11 == null || q12 == null || q21 == null || q22 == null) {
    warnings.push('Prior-risk table has a gap at the required grid point.');
    return { risk: null, warnings };
  }
  // Bilinear.
  const t = ageHi === ageLo ? 0 : (age - ageLo) / (ageHi - ageLo);
  const u = gaHi === gaLo ? 0 : (gaDays - gaLo) / (gaHi - gaLo);
  const risk =
    q11 * (1 - t) * (1 - u) +
    q12 * (1 - t) * u +
    q21 * t * (1 - u) +
    q22 * t * u;
  return { risk: Math.max(0, Math.min(1, risk)), warnings };
}

/** Convert a probability to "1 in N" display, guarding divide-by-zero. */
export function toOneInN(p: number | null): string | null {
  if (p == null || !Number.isFinite(p) || p <= 0) return null;
  if (p >= 1) return '1 in 1';
  const n = Math.round(1 / p);
  return `1 in ${n.toLocaleString()}`;
}

export function oddsFromProb(p: number): number {
  return p / (1 - p);
}
export function probFromOdds(o: number): number {
  return o / (1 + o);
}

/**
 * Compute the full risk for one condition. Pure function — all parameters are
 * passed in. Returns `configured: false` (with null posteriorRisk) when any
 * required input is missing.
 */
export function computeConditionRisk(
  input: RiskCalculationInput,
  deps: {
    correctionFactors: CorrectionFactorParams[];
    lrDistributions: LRDistribution[];
    priorRiskTable: PriorRiskTable | undefined;
  },
): ConditionRiskResult {
  const warnings: string[] = [];
  const markers: MarkerRiskResult[] = [];
  let combinedLr = 1;
  let allLrPresent = true;
  let anyMeasurement = false;

  for (const m of input.measurements) {
    const mw: string[] = [];
    anyMeasurement = true;
    // rawRatio
    let rawRatio: number | null = null;
    if (m.referenceMedian != null && m.referenceMedian > 0) {
      rawRatio = m.measuredValue / m.referenceMedian;
    } else {
      mw.push('No reference median for this marker; raw ratio unavailable.');
    }
    // correction
    let correctedMoM: number | null = null;
    let applied: MarkerRiskResult['correctionApplied'] = null;
    if (rawRatio != null) {
      const factor = pickCorrectionFactor(m.markerId, deps.correctionFactors, input.context);
      const r = applyCorrection(rawRatio, factor);
      correctedMoM = r.correctedMoM;
      applied = r.applied;
    }
    // log10 MoM
    let log10MoM: number | null = null;
    if (correctedMoM != null && correctedMoM > 0) {
      log10MoM = Math.log(correctedMoM) / LN10;
    } else if (correctedMoM != null) {
      mw.push('Corrected MoM is non-positive; log10 undefined.');
    }
    // LR
    let lr: number | null = null;
    if (log10MoM != null) {
      const dist = deps.lrDistributions.find(
        (d) => d.markerId === m.markerId && d.condition === input.condition && d.active,
      );
      const lrRes = computeMarkerLR(log10MoM, dist);
      lr = lrRes.lr;
      mw.push(...lrRes.warnings);
      if (lr != null) {
        combinedLr *= lr;
      } else {
        allLrPresent = false;
      }
    } else {
      allLrPresent = false;
    }
    markers.push({
      markerId: m.markerId,
      measuredValue: m.measuredValue,
      referenceMedian: m.referenceMedian,
      rawRatio,
      correctionApplied: applied,
      correctedMoM,
      log10MoM,
      lr,
      warnings: mw,
    });
  }

  if (!anyMeasurement) {
    warnings.push('No measurements provided.');
  }

  // Prior risk.
  let priorRisk: number | null = null;
  if (input.context.maternalAge != null && input.context.gaDays != null) {
    const pr = interpolatePriorRisk(input.context.maternalAge, input.context.gaDays, deps.priorRiskTable);
    priorRisk = pr.risk;
    warnings.push(...pr.warnings);
  } else {
    warnings.push('Maternal age or gestational age missing; prior risk unavailable.');
  }

  const configured = anyMeasurement && allLrPresent && priorRisk != null;
  let posteriorRisk: number | null = null;
  let posteriorOdds: number | null = null;
  let priorOdds: number | null = null;
  if (configured && priorRisk != null) {
    priorOdds = oddsFromProb(priorRisk);
    posteriorOdds = priorOdds * combinedLr;
    posteriorRisk = probFromOdds(posteriorOdds);
  } else if (!allLrPresent) {
    warnings.push('One or more marker likelihood ratios unavailable; posterior risk not computed.');
  }

  return {
    condition: input.condition,
    configured,
    priorRisk,
    priorOdds,
    combinedLr: configured ? combinedLr : (allLrPresent ? combinedLr : null),
    posteriorOdds,
    posteriorRisk,
    riskRatio: toOneInN(posteriorRisk),
    markers,
    warnings,
    computedAt: new Date().toISOString(),
  };
}

export const ALL_CONDITIONS: ConditionKey[] = [
  'trisomy_21', 'trisomy_18', 'trisomy_13', 'turner', 'sex_chromosome',
  'neural_tube_defect', 'pre_eclampsia', 'custom',
];
