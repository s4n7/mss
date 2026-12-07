// ID generation: cryptographically-secure, URL-safe, prefixed by entity.
import { randomBytes } from '@/security/crypto';

export function uid(prefix = ''): string {
  const bytes = randomBytes(12);
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return prefix ? `${prefix}_${s}` : s;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
