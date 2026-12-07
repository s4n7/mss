// Generic encrypted repository: encrypt on write, decrypt on read.
// Used by all sensitive domain tables (patients, pregnancies, samples, etc.).
import type { Table } from 'dexie';
import type { EncryptedRecord } from './db';
import { encryptJson, decryptJson } from '@/security/encryption';

/**
 * `indexProjector` extracts NON-sensitive denormalized fields for query indexing.
 * Patient-identifying fields must NEVER be projected here.
 */
export type IndexProjector<T> = (record: T) => Record<string, string | number | boolean>;

export async function putEncrypted<T>(
  table: Table<EncryptedRecord, string>,
  id: string,
  value: T,
  projector?: IndexProjector<T>,
): Promise<void> {
  const ct = await encryptJson(value);
  const rec: EncryptedRecord = {
    id,
    blob: ct.ciphertext,
    iv: ct.iv,
    idx: projector ? projector(value) : undefined,
    updatedAt: (value as { updatedAt?: string }).updatedAt ?? new Date().toISOString(),
  };
  await table.put(rec);
}

export async function getEncrypted<T>(
  table: Table<EncryptedRecord, string>,
  id: string,
): Promise<T | undefined> {
  const rec = await table.get(id);
  if (!rec) return undefined;
  return decryptJson<T>({ ciphertext: rec.blob, iv: rec.iv });
}

export async function getManyEncrypted<T>(
  table: Table<EncryptedRecord, string>,
  ids: string[],
): Promise<T[]> {
  const recs = await table.bulkGet(ids);
  const out: T[] = [];
  for (const rec of recs) {
    if (!rec) continue;
    out.push(await decryptJson<T>({ ciphertext: rec.blob, iv: rec.iv }));
  }
  return out;
}

export async function getAllEncrypted<T>(
  table: Table<EncryptedRecord, string>,
): Promise<T[]> {
  const recs = await table.toArray();
  const out: T[] = [];
  for (const rec of recs) {
    out.push(await decryptJson<T>({ ciphertext: rec.blob, iv: rec.iv }));
  }
  return out;
}

/** Filter over encrypted records by reading all then filtering in memory. */
export async function filterEncrypted<T>(
  table: Table<EncryptedRecord, string>,
  predicate: (rec: T) => boolean,
): Promise<T[]> {
  const all = await getAllEncrypted<T>(table);
  return all.filter(predicate);
}
