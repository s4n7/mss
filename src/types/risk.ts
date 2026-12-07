// Risk calculation types.
// All statistical parameters are USER-SUPPLIED. The engine never invents
// medians, correction factors, likelihood-ratio distribution parameters, or
// prior risks. With nothing configured, the engine returns an "unconfigured"
// result instead of a number.

export type ConditionKey =
  | 'trisomy_21'
  | 'trisomy_18'
  | 'trisomy_13'
  | 'turner'
  | 'sex_chromosome'
  | 'neural_tube_defect'
  | 'pre_eclampsia'
  | 'custom';

export type FactorType = 'weight' | 'smoking' | 'diabetes' | 'ivf' | 'population' | 'other';

/** A single correction-factor parameter set, applicable to one marker. */
export interface CorrectionFactorParams {
  id: string;
  name: string;
  markerId: string;
  factorType: FactorType;
  // Multiplicative factor applied to the raw ratio: correctedMoM = rawRatio * factor.
  // For weight correction the factor is typically a function of weight; we store
  // a polynomial or a lookup. To keep it simple and user-auditable we store an
  // explicit multiplicative factor plus optional weight-band table.
  factor: number; // default 1.0 (no correction)
  // Optional weight-band lookup: [{ minKg, maxKg, factor }]. If present and the
  // pregnancy weight falls in a band, that band's factor overrides `factor`.
  weightBands?: Array<{ minKg: number; maxKg: number; factor: number }>;
  active: boolean;
  source: string;
  validationEvidence: string;
}

/** Likelihood-ratio distribution for one marker × one condition.
 *  Modeled as Gaussian on log10(MoM). */
export interface LRDistribution {
  id: string;
  markerId: string;
  condition: ConditionKey;
  // Affected population
  affectedLog10Mean: number;
  affectedLog10Sd: number;
  // Unaffected population
  unaffectedLog10Mean: number;
  unaffectedLog10Sd: number;
  active: boolean;
  source: string;
}

/** A point in a prior-risk table: maternal age (years) × gestational age (days). */
export interface PriorRiskPoint {
  maternalAge: number; // years (integer or decimal)
  gaDays: number; // gestational age in days
  risk: number; // prior probability (0..1)
}

/** A prior-risk table for one condition. */
export interface PriorRiskTable {
  id: string;
  condition: ConditionKey;
  name: string;
  points: PriorRiskPoint[];
  active: boolean;
  source: string;
}

/** Screening protocol: which markers and conditions to combine. */
export interface ScreeningProtocol {
  id: string;
  name: string;
  workflow: string; // matches ScreeningWorkflow
  condition: ConditionKey;
  markerIds: string[]; // markers included for this protocol/condition
  active: boolean;
}

/** A complete marker-level result in the risk pipeline. */
export interface MarkerRiskResult {
  markerId: string;
  measuredValue: number;
  referenceMedian: number | null;
  rawRatio: number | null;
  correctionApplied: { factorId: string; name: string; factor: number } | null;
  correctedMoM: number | null;
  log10MoM: number | null;
  lr: number | null; // likelihood ratio for the condition
  warnings: string[];
}

/** The final computed risk for one condition. */
export interface ConditionRiskResult {
  condition: ConditionKey;
  configured: boolean; // false if any required input is missing
  priorRisk: number | null;
  priorOdds: number | null;
  combinedLr: number | null;
  posteriorOdds: number | null;
  posteriorRisk: number | null; // 0..1
  riskRatio: string | null; // "1 in N"
  markers: MarkerRiskResult[];
  warnings: string[];
  computedAt: string;
}

export interface RiskCalculationInput {
  protocolId: string;
  condition: ConditionKey;
  markerIds: string[];
  // Per-marker measured values + matched reference medians.
  measurements: Array<{
    markerId: string;
    measuredValue: number;
    unit: string;
    referenceMedian: number | null;
  }>;
  // Patient/pregnancy context for correction factors + prior risk.
  context: {
    maternalAge?: number;
    gaDays?: number;
    weightKg?: number;
    smoking?: boolean;
    diabetes?: boolean;
    ivf?: boolean;
    pregnancyType?: string;
    fetalCount?: number;
  };
}
