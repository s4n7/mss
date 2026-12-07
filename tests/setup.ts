// Vitest setup: install fake-indexeddb so Dexie works in jsdom, and add
// jest-dom matchers.
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { _resetDBForTest } from '@/database/db';

// Reset IndexedDB + the cached Dexie singleton between tests so each test
// starts with an empty database.
beforeEach(() => {
  _resetDBForTest();
  (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB = new IDBFactory();
  (globalThis as unknown as { IDBKeyRange: typeof IDBKeyRange }).IDBKeyRange = IDBKeyRange;
});

afterEach(() => {
  vi.restoreAllMocks();
});

// jsdom doesn't provide crypto.subtle; ensure presence via Node's webcrypto.
if (!globalThis.crypto) {
  (globalThis as unknown as { crypto: Crypto }).crypto = webcrypto as unknown as Crypto;
}
