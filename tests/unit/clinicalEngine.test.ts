// Clinical engine tests: raw ratio + reference matching + disabled safeguards.
import { describe, it, expect } from 'vitest';
import {
  computeRawRatio, matchReferenceMedian, RAW_RATIO_LABEL,
  clinicallyCorrectedMoM, aneuploidyRisk, trisomy21Risk, trisomy18Risk,
  trisomy13Risk, preEclampsiaRisk, likelihoodRatio,
  finalClinicalRiskClassification, DISABLED_CLINICAL_FEATURES,
  ClinicalCalculationDisabledError,
} from '@/domain/clinicalEngine';
import type { ReferenceMedianCandidate } from '@/domain/clinicalEngine';

describe('raw ratio calculation', () => {
  it('computes measured / reference median', () => {
    const r = computeRawRatio({ measuredValue: 2.0, referenceMedian: 1.0 });
    expect(r).not.toBeNull();
    expect(r!.rawRatio).toBe(2.0);
  });

  it('returns the explicit non-MoM label', () => {
    const r = computeRawRatio({ measuredValue: 1.0, referenceMedian: 1.0 });
    expect(r!.label).toBe(RAW_RATIO_LABEL);
    expect(r!.label).toContain('not clinically corrected MoM');
  });

  it('returns null on invalid inputs', () => {
    expect(computeRawRatio({ measuredValue: NaN, referenceMedian: 1 })).toBeNull();
    expect(computeRawRatio({ measuredValue: 1, referenceMedian: NaN })).toBeNull();
  });

  it('warns on non-positive reference median', () => {
    const r = computeRawRatio({ measuredValue: 1, referenceMedian: 0 });
    expect(r).not.toBeNull();
    expect(Number.isNaN(r!.rawRatio)).toBe(true);
    expect(r!.warnings.length).toBeGreaterThan(0);
  });

  it('warns on negative measured value', () => {
    const r = computeRawRatio({ measuredValue: -5, referenceMedian: 1 });
    expect(r!.warnings.some((w) => w.includes('negative'))).toBe(true);
  });
});

describe('reference matching', () => {
  const base: ReferenceMedianCandidate = {
    id: 'm1', datasetId: 'ds1', markerId: 'b1', unit: 'IU/mL', specimen: 'serum',
    gaDays: 91, medianValue: 1.0, datasetApprovalStatus: 'approved',
  };

  it('matches an exact marker/unit/specimen with approved dataset', () => {
    const r = matchReferenceMedian(
      { markerId: 'b1', unit: 'IU/mL', specimen: 'serum', gaDays: 91 },
      [base],
    );
    expect(r.matched).not.toBeNull();
    expect(r.matched!.id).toBe('m1');
  });

  it('rejects unit mismatch', () => {
    const r = matchReferenceMedian(
      { markerId: 'b1', unit: 'ng/mL', specimen: 'serum', gaDays: 91 },
      [base],
    );
    expect(r.matched).toBeNull();
    expect(r.warnings.some((w) => w.includes('Unit mismatch'))).toBe(true);
  });

  it('rejects specimen mismatch', () => {
    const r = matchReferenceMedian(
      { markerId: 'b1', unit: 'IU/mL', specimen: 'plasma', gaDays: 91 },
      [base],
    );
    expect(r.matched).toBeNull();
  });

  it('rejects non-approved datasets', () => {
    const r = matchReferenceMedian(
      { markerId: 'b1', unit: 'IU/mL', specimen: 'serum', gaDays: 91 },
      [{ ...base, datasetApprovalStatus: 'draft' }],
    );
    expect(r.matched).toBeNull();
  });

  it('rejects datasets outside effective dates', () => {
    const r = matchReferenceMedian(
      { markerId: 'b1', unit: 'IU/mL', specimen: 'serum', gaDays: 91 },
      [{ ...base, datasetEffectiveFrom: '2099-01-01' }],
    );
    expect(r.matched).toBeNull();
  });

  it('warns when only a non-exact GA is available (no extrapolation)', () => {
    const r = matchReferenceMedian(
      { markerId: 'b1', unit: 'IU/mL', specimen: 'serum', gaDays: 95 },
      [{ ...base, gaDays: 91 }],
    );
    expect(r.matched).not.toBeNull();
    expect(r.warnings.some((w) => w.includes('No exact-match'))).toBe(true);
  });

  it('picks the closest GA among multiple compatible', () => {
    const r = matchReferenceMedian(
      { markerId: 'b1', unit: 'IU/mL', specimen: 'serum', gaDays: 95 },
      [
        { ...base, id: 'a', gaDays: 91 },
        { ...base, id: 'b', gaDays: 98 },
      ],
    );
    expect(r.matched!.id).toBe('b'); // 98 is closer to 95 than 91
  });
});

describe('legacy clinical stubs redirect to the risk engine', () => {
  it('all legacy stubs throw ClinicalCalculationDisabledError', () => {
    expect(() => clinicallyCorrectedMoM()).toThrow(ClinicalCalculationDisabledError);
    expect(() => aneuploidyRisk()).toThrow(ClinicalCalculationDisabledError);
    expect(() => trisomy21Risk()).toThrow(ClinicalCalculationDisabledError);
    expect(() => trisomy18Risk()).toThrow(ClinicalCalculationDisabledError);
    expect(() => trisomy13Risk()).toThrow(ClinicalCalculationDisabledError);
    expect(() => preEclampsiaRisk()).toThrow(ClinicalCalculationDisabledError);
    expect(() => likelihoodRatio()).toThrow(ClinicalCalculationDisabledError);
    expect(() => finalClinicalRiskClassification()).toThrow(ClinicalCalculationDisabledError);
  });

  it('retains the legacy feature-name list for backward compatibility', () => {
    expect(DISABLED_CLINICAL_FEATURES).toEqual([
      'clinicallyCorrectedMoM',
      'aneuploidyRisk',
      'trisomy21Risk',
      'trisomy18Risk',
      'trisomy13Risk',
      'preEclampsiaRisk',
      'likelihoodRatio',
      'finalClinicalRiskClassification',
    ]);
  });

  it('error message points to the risk engine and validation docs', () => {
    try {
      trisomy21Risk();
    } catch (e) {
      expect((e as Error).message).toContain('risk engine');
      expect((e as Error).message).toContain('CLINICAL_VALIDATION');
    }
  });
});
