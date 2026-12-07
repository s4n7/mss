# Database

## Engine

Dexie.js over IndexedDB. Single database named `msscreenr`.

## Schema version

`SCHEMA_VERSION = 1` (defined in `src/database/db.ts`).

Future schema changes must increment the version and add a Dexie migration
(`.version(N).stores(...).upgrade(...)`). Restores check
`envelope.schemaVersion === SCHEMA_VERSION` and refuse incompatible backups.

## Tables

### Encrypted tables (sensitive — ciphertext at rest)

Each encrypted row has the shape:

```ts
interface EncryptedRecord {
  id: string;
  blob: string;   // base64 AES-GCM ciphertext of the JSON-serialized entity
  iv: string;     // base64 96-bit IV
  idx?: Record<string, string | number | boolean>; // non-identifying query fields
  updatedAt: string;
}
```

| Table        | Indexes                                                              |
|--------------|----------------------------------------------------------------------|
| patients     | `id, idx.archived, updatedAt`                                        |
| pregnancies  | `id, idx.patientId, idx.gaSource, updatedAt`                         |
| samples      | `id, idx.accessionNumber, idx.patientId, idx.pregnancyId, idx.status, updatedAt` |
| episodes     | `id, idx.patientId, idx.pregnancyId, idx.sampleId, idx.workflow, idx.status, updatedAt` |
| results      | `id, idx.sampleId, idx.episodeId, idx.biomarkerId, idx.status, updatedAt` |
| reports      | `id, idx.episodeId, idx.sampleId, idx.patientId, idx.reportType, updatedAt` |
| audit        | `id, idx.category, idx.createdAt, idx.entityId, idx.severity`        |

**The `idx` projection must never contain patient-identifying data.** Patient
MRNs and names are intentionally NOT projected; uniqueness is enforced by
decrypting all records. (A test in `tests/integration/database.test.ts` asserts
that stored rows do not contain plaintext MRN/field names.)

### Configuration tables (non-PII, plain)

| Table             | Indexes                                                       |
|-------------------|---------------------------------------------------------------|
| biomarkers        | `id, key, name, active, category, updatedAt`                 |
| referenceDatasets | `id, markerId, approvalStatus, version, updatedAt`           |
| referenceMedians  | `id, datasetId, markerId, unit, specimen, gaDays, [datasetId+gaDays]` |
| correctionFactors | `id, markerId, factorType, active, approvalStatus, updatedAt`|
| qcControls        | `id, markerId, level, active, updatedAt`                     |
| qcObservations    | `id, controlId, markerId, observationDate`                   |
| instruments       | `id, name, active, updatedAt`                                |
| assays            | `id, name, markerId, active, updatedAt`                      |
| reagentLots       | `id, assayId, lotNumber, active, updatedAt`                  |
| users             | `id, username, active, updatedAt`                            |
| settings          | `key, updatedAt`                                             |

## Relationships

- `Pregnancy.patientId → Patient.id`
- `Sample.{patientId,pregnancyId} → Patient/Pregnancy`
- `ScreeningEpisode.{patientId,pregnancyId,sampleId} → …`
- `LaboratoryResult.{sampleId,episodeId,biomarkerId} → …`
- `ReferenceMedian.datasetId → ReferenceDataset.id`
- `QCObservation.controlId → QCControl.id`

Referential consistency is enforced in the service layer (transactions wrap
multi-table writes). Orphaned records are avoided by validating parent IDs on
create.

## Transactions

Multi-table writes (backup restore, status transitions) use Dexie transactions
for atomicity.

## Migrations

Dexie's `.version(N)` API is used. To add a migration:

1. Bump `SCHEMA_VERSION` in `src/database/db.ts`.
2. Add `this.version(N).stores({...}).upgrade(async tx => {...})`.
3. Add a migration test in `tests/integration/`.
4. Update the backup `schemaVersion` check in `backupService.ts`.

No migration has been needed yet (v1 is the initial release).
