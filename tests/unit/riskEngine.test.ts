// Pure risk engine unit tests.
import { describe, it, expect } from 'vitest';
import {
  computeConditionRisk, pickCorrectionFactor, applyCorrection, computeMarkerLR,
  interpolatePriorRisk, toOneInN, oddsFromProb, probFromOdds,
} from '@/domain/riskEngine';
import type {
  CorrectionFactorParams, LRDistribution, PriorRiskTable, RiskCalculationInput,
} from '@/types/risk';

const baseFactor = (over: Partial<CorrectionFactorParams> = {}): CorrectionFactorParams => ({
  id: 'f1', name: 'weight', markerId: 'm1', factorType: 'weight', factor: 1.0,
  active: true, source: 's', validationEvidence: 's', ...over,
});

const baseDist = (over: Partial<LRDistribution> = {}): LRDistribution => ({
  id: 'd1', markerId: 'm1', condition: 'trisomy_21',
  affectedLog10Mean: -0.2, affectedLog10Sd: 0.3,
  unaffectedLog10Mean: 0.0, unaffectedLog10Sd: 0.3,
  active: true, source: 's', ...over,
});

const basePrior = (over: Partial<PriorRiskTable> = {}): PriorRiskTable => ({
  id: 'p1', condition: 'trisomy_21', name: 'T21 prior',
  points: [
    { maternalAge: 30, gaDays: 77, risk: 0.001 },
    { maternalAge: 30, gaDays: 91, risk: 0.0015 },
    { maternalAge: 35, gaDays: 77, risk: 0.003 },
    { maternalAge: 35, gaDays: 91, risk: 0.004 },
  ],
  active: true, source: 's', ...over,
});

const baseInput = (over: Partial<RiskCalculationInput> = {}): RiskCalculationInput => ({
  protocolId: '', condition: 'trisomy_21', markerIds: ['m1'],
  measurements: [{ markerId: 'm1', measuredValue: 2.0, unit: 'IU/mL', referenceMedian: 1.0 }],
  context: { maternalAge: 32, gaDays: 84, weightKg: 70 },
  ...over,
});

describe('risk engine — pure helpers', () => {
  it('pickCorrectionFactor returns the active factor for the marker', () => {
    const f = pickCorrectionFactor('m1', [baseFactor({ factor: 1.1 })], { weightKg: 70 });
    expect(f?.factor).toBe(1.1);
  });

  it('pickCorrectionFactor ignores inactive factors', () => {
    const f = pickCorrectionFactor('m1', [baseFactor({ active: false })], { weightKg: 70 });
    expect(f).toBeNull();
  });

  it('pickCorrectionFactor uses weight band when present and weight matches', () => {
    const f = pickCorrectionFactor('m1', [baseFactor({ factor: 1.0, weightBands: [{ minKg: 60, maxKg: 80, factor: 1.05 }] })], { weightKg: 70 });
    expect(f?.factor).toBe(1.05);
  });

  it('pickCorrectionFactor falls back to base factor when weight out of band', () => {
    const f = pickCorrectionFactor('m1', [baseFactor({ factor: 1.0, weightBands: [{ minKg: 80, maxKg: 100, factor: 1.05 }] })], { weightKg: 70 });
    expect(f?.factor).toBe(1.0);
  });

  it('applyCorrection multiplies raw ratio by factor', () => {
    const r = applyCorrection(2.0, baseFactor({ factor: 1.1 }));
    expect(r.correctedMoM).toBeCloseTo(2.2, 6);
    expect(r.applied?.factor).toBe(1.1);
  });

  it('applyCorrection returns raw ratio when no factor', () => {
    const r = applyCorrection(2.0, null);
    expect(r.correctedMoM).toBe(2.0);
    expect(r.applied).toBeNull();
  });

  it('computeMarkerLR returns a positive LR for a valid distribution', () => {
    const r = computeMarkerLR(-0.2, baseDist());
    expect(r.lr).not.toBeNull();
    expect(r.lr!).toBeGreaterThan(0);
  });

  it('computeMarkerLR returns null + warning when no distribution', () => {
    const r = computeMarkerLR(-0.2, undefined);
    expect(r.lr).toBeNull();
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it('computeMarkerLR rejects non-positive SD', () => {
    const r = computeMarkerLR(-0.2, baseDist({ affectedLog10Sd: 0 }));
    expect(r.lr).toBeNull();
  });

  it('interpolatePriorRisk bilinearly interpolates within the grid', () => {
    // midpoint of (30,77)=0.001 and (35,91)=0.004 → expect ~0.0025
    const r = interpolatePriorRisk(32.5, 84, basePrior());
    expect(r.risk).not.toBeNull();
    expect(r.risk!).toBeGreaterThan(0.001);
    expect(r.risk!).toBeLessThan(0.004);
  });

  it('interpolatePriorRisk returns exact point when on grid', () => {
    const r = interpolatePriorRisk(30, 77, basePrior());
    expect(r.risk).toBeCloseTo(0.001, 10);
  });

  it('interpolatePriorRisk refuses extrapolation outside range', () => {
    const r = interpolatePriorRisk(20, 50, basePrior());
    expect(r.risk).toBeNull();
    expect(r.warnings.some((w) => w.includes('out of table range'))).toBe(true);
  });

  it('interpolatePriorRisk returns null when no table', () => {
    const r = interpolatePriorRisk(30, 77, undefined);
    expect(r.risk).toBeNull();
  });

  it('toOneInN formats probabilities', () => {
    expect(toOneInN(0.01)).toBe('1 in 100');
    expect(toOneInN(0)).toBeNull();
    expect(toOneInN(null)).toBeNull();
  });

  it('odds/prob round-trip', () => {
    expect(probFromOdds(oddsFromProb(0.25))).toBeCloseTo(0.25, 10);
  });
});

describe('risk engine — full pipeline', () => {
  it('computes posterior risk when fully configured', () => {
    const res = computeConditionRisk(baseInput(), {
      correctionFactors: [baseFactor({ factor: 1.0 })],
      lrDistributions: [baseDist()],
      priorRiskTable: basePrior(),
    });
    expect(res.configured).toBe(true);
    expect(res.priorRisk).not.toBeNull();
    expect(res.combinedLr).not.toBeNull();
    expect(res.posteriorRisk).not.toBeNull();
    expect(res.riskRatio).toBeTruthy();
    // Posterior risk should differ from prior when LR != 1
    expect(res.posteriorRisk).not.toBeCloseTo(res.priorRisk!, 6);
  });

  it('returns configured:false when no LR distribution', () => {
    const res = computeConditionRisk(baseInput(), {
      correctionFactors: [],
      lrDistributions: [],
      priorRiskTable: basePrior(),
    });
    expect(res.configured).toBe(false);
    expect(res.posteriorRisk).toBeNull();
  });

  it('returns configured:false when no prior table', () => {
    const res = computeConditionRisk(baseInput(), {
      correctionFactors: [],
      lrDistributions: [baseDist()],
      priorRiskTable: undefined,
    });
    expect(res.configured).toBe(false);
    expect(res.posteriorRisk).toBeNull();
  });

  it('returns configured:false when no reference median', () => {
    const res = computeConditionRisk(baseInput({ measurements: [{ markerId: 'm1', measuredValue: 2.0, unit: 'IU/mL', referenceMedian: null }] }), {
      correctionFactors: [],
      lrDistributions: [baseDist()],
      priorRiskTable: basePrior(),
    });
    expect(res.configured).toBe(false);
  });

  it('applies correction factor to compute corrected MoM', () => {
    const res = computeConditionRisk(baseInput(), {
      correctionFactors: [baseFactor({ factor: 1.5 })],
      lrDistributions: [baseDist()],
      priorRiskTable: basePrior(),
    });
    expect(res.markers[0].correctedMoM).toBeCloseTo(3.0, 6); // 2.0 * 1.5
    expect(res.markers[0].correctionApplied?.factor).toBe(1.5);
  });

  it('combines LRs across multiple markers (multiplicative)', () => {
    const input = baseInput({
      markerIds: ['m1', 'm2'],
      measurements: [
        { markerId: 'm1', measuredValue: 2.0, unit: 'IU/mL', referenceMedian: 1.0 },
        { markerId: 'm2', measuredValue: 1.0, unit: 'IU/mL', referenceMedian: 1.0 },
      ],
    });
    const res = computeConditionRisk(input, {
      correctionFactors: [],
      lrDistributions: [
        baseDist({ id: 'd1', markerId: 'm1' }),
        baseDist({ id: 'd2', markerId: 'm2' }),
      ],
      priorRiskTable: basePrior(),
    });
    expect(res.configured).toBe(true);
    expect(res.markers).toHaveLength(2);
    // combinedLr = lr1 * lr2
    expect(res.combinedLr).toBeCloseTo(res.markers[0].lr! * res.markers[1].lr!, 6);
  });

  it('returns configured:false when any marker LR missing', () => {
    const input = baseInput({
      markerIds: ['m1', 'm2'],
      measurements: [
        { markerId: 'm1', measuredValue: 2.0, unit: 'IU/mL', referenceMedian: 1.0 },
        { markerId: 'm2', measuredValue: 1.0, unit: 'IU/mL', referenceMedian: 1.0 },
      ],
    });
    const res = computeConditionRisk(input, {
      correctionFactors: [],
      lrDistributions: [baseDist({ id: 'd1', markerId: 'm1' })], // m2 has none
      priorRiskTable: basePrior(),
    });
    expect(res.configured).toBe(false);
    expect(res.posteriorRisk).toBeNull();
  });

  it('records per-marker warnings for missing reference median', () => {
    const res = computeConditionRisk(baseInput({ measurements: [{ markerId: 'm1', measuredValue: 2.0, unit: 'IU/mL', referenceMedian: null }] }), {
      correctionFactors: [],
      lrDistributions: [baseDist()],
      priorRiskTable: basePrior(),
    });
    expect(res.markers[0].warnings.some((w) => w.includes('reference median'))).toBe(true);
  });
});
