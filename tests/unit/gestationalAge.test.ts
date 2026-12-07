// Gestational age + maternal calc tests.
import { describe, it, expect } from 'vitest';
import {
  daysBetween, gestationalAgeDays, daysToWeeksDays, weeksDaysToDays,
  eddFromLmp, isValidGASource,
} from '@/utils/gestationalAge';
import { computeBMI, maternalAgeAtLmp } from '@/utils/maternal';

describe('gestational age', () => {
  it('daysBetween computes whole days', () => {
    expect(daysBetween('2026-01-10', '2026-01-01')).toBe(9);
  });

  it('gestationalAgeDays from LMP', () => {
    const p = { gaSource: 'lmp' as const, lmpDate: '2026-01-01' };
    expect(gestationalAgeDays(p, '2026-01-15')).toBe(14);
  });

  it('returns null for future-dated LMP', () => {
    const p = { gaSource: 'lmp' as const, lmpDate: '2026-12-31' };
    expect(gestationalAgeDays(p, '2026-01-01')).toBeNull();
  });

  it('ultrasound source uses manual GA when provided (no proprietary equation)', () => {
    const p = { gaSource: 'ultrasound_crl' as const, gaWeeks: 12, gaDays: 3 };
    expect(gestationalAgeDays(p, '2026-01-01')).toBe(87);
  });

  it('ultrasound source returns null without manual GA', () => {
    const p = { gaSource: 'ultrasound_crl' as const };
    expect(gestationalAgeDays(p, '2026-01-01')).toBeNull();
  });

  it('weeks/days conversion round-trips', () => {
    expect(daysToWeeksDays(91)).toEqual({ weeks: 13, days: 0 });
    expect(daysToWeeksDays(95)).toEqual({ weeks: 13, days: 4 });
    expect(weeksDaysToDays(13, 4)).toBe(95);
  });

  it('eddFromLmp adds 280 days (Naegele)', () => {
    expect(eddFromLmp('2026-01-01')).toBe('2026-10-08');
  });

  it('isValidGASource accepts valid sources', () => {
    expect(isValidGASource('lmp')).toBe(true);
    expect(isValidGASource('manual')).toBe(true);
    expect(isValidGASource('bogus')).toBe(false);
  });
});

describe('maternal calcs', () => {
  it('computes BMI', () => {
    expect(computeBMI(70, 170)).toBe(24.2);
  });
  it('returns undefined for invalid inputs', () => {
    expect(computeBMI(0, 170)).toBeUndefined();
    expect(computeBMI(70, 0)).toBeUndefined();
  });
  it('computes maternal age at LMP', () => {
    expect(maternalAgeAtLmp('1990-01-01', '2026-01-01')).toBeCloseTo(36.0, 1);
  });
  it('returns undefined when LMP before DOB', () => {
    expect(maternalAgeAtLmp('2026-01-01', '2020-01-01')).toBeUndefined();
  });
});
