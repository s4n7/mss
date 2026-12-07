// Westgard multi-rule QC evaluation.
// Rules are CONFIGURABLE (per AGENTS.md §6.10). Default ruleset is conservative.
// We DO NOT invent control limits — target mean and SD are user-supplied per
// QC control definition.

export type WestgardRuleName = '1_2s' | '1_3s' | '2_2s' | 'R_4s' | '4_1s' | '10x';

export interface WestgardConfig {
  // Warning rule (1_2s) triggers 'review' status, not 'reject'.
  enabled: Record<WestgardRuleName, boolean>;
}

export const DEFAULT_WESTGARD_CONFIG: WestgardConfig = {
  enabled: {
    '1_2s': true,
    '1_3s': true,
    '2_2s': true,
    'R_4s': true,
    '4_1s': true,
    '10x': true,
  },
};

export interface QCEvaluationInput {
  observed: number;
  targetMean: number;
  sd: number;
  // Recent prior observations (most-recent-last) for trend rules.
  priorObservations: number[];
  config: WestgardConfig;
}

export interface QCEvaluationResult {
  status: 'accept' | 'reject' | 'review';
  violatedRules: WestgardRuleName[];
  zScore: number;
}

export function evaluateQC(input: QCEvaluationInput): QCEvaluationResult {
  const { observed, targetMean, sd, priorObservations, config } = input;
  const violated: WestgardRuleName[] = [];
  if (!(sd > 0)) {
    return { status: 'reject', violatedRules: [], zScore: NaN };
  }
  const z = (observed - targetMean) / sd;

  // 1_3s: single point outside ±3 SD → reject
  if (config.enabled['1_3s'] && Math.abs(z) > 3) violated.push('1_3s');
  // 1_2s: single point outside ±2 SD → review (warning)
  if (config.enabled['1_2s'] && Math.abs(z) > 2 && Math.abs(z) <= 3) violated.push('1_2s');

  // 2_2s: two consecutive points outside ±2 SD on same side
  if (config.enabled['2_2s']) {
    const last = priorObservations[priorObservations.length - 1];
    if (last != null) {
      const lastZ = (last - targetMean) / sd;
      if (Math.abs(lastZ) > 2 && Math.abs(z) > 2 && Math.sign(lastZ) === Math.sign(z)) {
        violated.push('2_2s');
      }
    }
  }

  // R_4s: range of two consecutive points > 4 SD
  if (config.enabled['R_4s']) {
    const last = priorObservations[priorObservations.length - 1];
    if (last != null) {
      const lastZ = (last - targetMean) / sd;
      if (Math.abs(lastZ - z) > 4) violated.push('R_4s');
    }
  }

  // 4_1s: four consecutive points exceed +1 SD or -1 SD on same side
  if (config.enabled['4_1s']) {
    const recent = [...priorObservations.slice(-3), observed];
    if (recent.length === 4) {
      const zs = recent.map((v) => (v - targetMean) / sd);
      const allPos = zs.every((zz) => zz > 1);
      const allNeg = zs.every((zz) => zz < -1);
      if (allPos || allNeg) violated.push('4_1s');
    }
  }

  // 10x: ten consecutive points on same side of mean
  if (config.enabled['10x']) {
    const recent = [...priorObservations.slice(-9), observed];
    if (recent.length === 10) {
      const allPos = recent.every((v) => v > targetMean);
      const allNeg = recent.every((v) => v < targetMean);
      if (allPos || allNeg) violated.push('10x');
    }
  }

  let status: QCEvaluationResult['status'] = 'accept';
  if (violated.some((r) => r === '1_3s' || r === '2_2s' || r === 'R_4s' || r === '4_1s' || r === '10x')) {
    status = 'reject';
  } else if (violated.includes('1_2s')) {
    status = 'review';
  }

  return { status, violatedRules: violated, zScore: z };
}
