// QC engine (Westgard) tests.
import { describe, it, expect } from 'vitest';
import { evaluateQC, DEFAULT_WESTGARD_CONFIG, type WestgardConfig } from '@/domain/qcEngine';

const cfg: WestgardConfig = DEFAULT_WESTGARD_CONFIG;

describe('Westgard QC evaluation', () => {
  it('accepts a point within ±1 SD', () => {
    const r = evaluateQC({ observed: 10, targetMean: 10, sd: 2, priorObservations: [], config: cfg });
    expect(r.status).toBe('accept');
    expect(r.violatedRules).toHaveLength(0);
    expect(r.zScore).toBe(0);
  });

  it('flags 1_2s as review when between 2 and 3 SD', () => {
    const r = evaluateQC({ observed: 14.5, targetMean: 10, sd: 2, priorObservations: [], config: cfg });
    expect(r.status).toBe('review');
    expect(r.violatedRules).toContain('1_2s');
  });

  it('rejects on 1_3s when beyond 3 SD', () => {
    const r = evaluateQC({ observed: 17, targetMean: 10, sd: 2, priorObservations: [], config: cfg });
    expect(r.status).toBe('reject');
    expect(r.violatedRules).toContain('1_3s');
  });

  it('rejects on 2_2s when two consecutive points exceed 2 SD same side', () => {
    const r = evaluateQC({ observed: 14.5, targetMean: 10, sd: 2, priorObservations: [14.6], config: cfg });
    expect(r.violatedRules).toContain('2_2s');
    expect(r.status).toBe('reject');
  });

  it('rejects on R_4s when two consecutive points span > 4 SD', () => {
    const r = evaluateQC({ observed: 15, targetMean: 10, sd: 2, priorObservations: [5], config: cfg });
    expect(r.violatedRules).toContain('R_4s');
    expect(r.status).toBe('reject');
  });

  it('rejects on 4_1s when four consecutive points exceed +1 SD', () => {
    // All four points (3 priors + observed) must exceed +1 SD (z > 1).
    const r = evaluateQC({ observed: 13, targetMean: 10, sd: 2, priorObservations: [12.5, 13, 12.5], config: cfg });
    expect(r.violatedRules).toContain('4_1s');
    expect(r.status).toBe('reject');
  });

  it('rejects on 10x when ten consecutive points on same side of mean', () => {
    const priors = Array.from({ length: 9 }, (_, i) => 10.1 + i * 0.01);
    const r = evaluateQC({ observed: 10.2, targetMean: 10, sd: 2, priorObservations: priors, config: cfg });
    expect(r.violatedRules).toContain('10x');
    expect(r.status).toBe('reject');
  });

  it('rejects when SD is non-positive (cannot evaluate)', () => {
    const r = evaluateQC({ observed: 10, targetMean: 10, sd: 0, priorObservations: [], config: cfg });
    expect(r.status).toBe('reject');
  });
});
