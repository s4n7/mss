// BMI and other maternal calculations.
export function computeBMI(weightKg?: number, heightCm?: number): number | undefined {
  if (weightKg == null || heightCm == null || weightKg <= 0 || heightCm <= 0) return undefined;
  const h = heightCm / 100;
  return Math.round((weightKg / (h * h)) * 10) / 10;
}

/** Maternal age at LMP in years (decimal). */
export function maternalAgeAtLmp(dob: string, lmpDate: string): number | undefined {
  if (!dob || !lmpDate) return undefined;
  const d1 = new Date(dob + 'T00:00:00Z');
  const d2 = new Date(lmpDate + 'T00:00:00Z');
  const ms = d2.getTime() - d1.getTime();
  if (ms < 0) return undefined;
  return Math.round((ms / (1000 * 60 * 60 * 24 * 365.25)) * 100) / 100;
}
