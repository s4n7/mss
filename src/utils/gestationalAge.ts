// Gestational age calculations.
// These are pure date arithmetic — NOT clinical risk calculations.
// Gestational age in days is computed from LMP or ultrasound dating.
// Ultrasound dating is NEVER applied silently: it requires explicit approval
// (see Pregnancy.gaApproved).
import type { GestationalAgeSource, Pregnancy } from '@/types/domain';

/** Days between two ISO dates (a - b), floored. */
export function daysBetween(a: string, b: string): number {
  const da = new Date(a + (a.length === 10 ? 'T00:00:00Z' : ''));
  const db = new Date(b + (b.length === 10 ? 'T00:00:00Z' : ''));
  const ms = da.getTime() - db.getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

/**
 * Compute gestational age in days at a given target date from the configured
 * gestational-age source on the pregnancy.
 *
 * - LMP: GA = targetDate - lmpDate (in days).
 * - Ultrasound CRL/BPD: not implemented here — these require validated
 *   reference equations (Hadlock etc.) which are proprietary/clinical and
 *   intentionally NOT bundled. The function returns null and the UI must
 *   prompt the user to enter GA manually or approve a manual value.
 * - IVF transfer / manual: uses the pregnancy's stored gaWeeks/gaDays if set.
 */
export function gestationalAgeDays(
  pregnancy: Pick<
    Pregnancy,
    'gaSource' | 'lmpDate' | 'crlMm' | 'bpdMm' | 'ultrasoundDate' | 'gaWeeks' | 'gaDays'
  >,
  targetDate: string,
): number | null {
  switch (pregnancy.gaSource) {
    case 'lmp': {
      if (!pregnancy.lmpDate) return null;
      const d = daysBetween(targetDate, pregnancy.lmpDate);
      return d >= 0 ? d : null;
    }
    case 'ultrasound_crl':
    case 'ultrasound_bpd':
      // Requires validated dating equations — disabled per clinical safety.
      // Fall back to manually-entered GA if provided.
      if (pregnancy.gaWeeks != null && pregnancy.gaDays != null) {
        return pregnancy.gaWeeks * 7 + pregnancy.gaDays;
      }
      return null;
    case 'ivf_transfer':
    case 'manual':
      if (pregnancy.gaWeeks != null && pregnancy.gaDays != null) {
        return pregnancy.gaWeeks * 7 + pregnancy.gaDays;
      }
      return null;
    default:
      return null;
  }
}

export function daysToWeeksDays(days: number): { weeks: number; days: number } {
  return { weeks: Math.floor(days / 7), days: days % 7 };
}

export function weeksDaysToDays(weeks: number, days: number): number {
  return weeks * 7 + Math.max(0, Math.min(6, days));
}

/**
 * Estimated due date from LMP (Naegele's rule: LMP + 280 days).
 * This is standard obstetric arithmetic, NOT a clinical risk calculation.
 */
export function eddFromLmp(lmpDate: string): string {
  const d = new Date(lmpDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 280);
  return d.toISOString().slice(0, 10);
}

export function isValidGASource(source: string): source is GestationalAgeSource {
  return (
    source === 'lmp' ||
    source === 'ultrasound_crl' ||
    source === 'ultrasound_bpd' ||
    source === 'ivf_transfer' ||
    source === 'manual'
  );
}
