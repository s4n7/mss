# Architecture

## Overview

M-Screen R is a **static-first** single-page application. After the HTML, JS,
CSS and service worker are loaded, the application runs entirely in the browser.
There is no server runtime, no API, no cloud database, and no telemetry.

```
┌──────────────────────────────────────────────────────────────┐
│ Browser (the only runtime)                                   │
│                                                              │
│  React UI ──► Domain services ──► Encrypted repository       │
│                  │                       │                   │
│                  ▼                       ▼                   │
│            Clinical engine          Dexie / IndexedDB         │
│            (raw ratio only;         (ciphertext at rest)      │
│             risk calcs DISABLED)                              │
│                  │                       ▲                   │
│                  ▼                       │                   │
│            Web Crypto API ──► in-memory session key           │
│            (AES-256-GCM, PBKDF2)        ▲                    │
│                                         │                    │
│  Service worker ──► static asset cache only (no PII)         │
└──────────────────────────────────────────────────────────────┘
```

## Layering (priority: privacy > clinical safety > data integrity > …)

1. **UI layer** (`src/app`, `src/modules`, `src/components`)
   React + Tailwind. HashRouter for GitHub Pages subpath compatibility. No
   business logic here; calls into services.

2. **Service layer** (`src/services`)
   Orchestrates domain operations, enforces validation, writes audit events.
   Each entity has its own service (`patientService`, `pregnancyService`, …).

3. **Domain layer** (`src/domain`)
   Pure calculation engines with no I/O:
   - `clinicalEngine` — raw ratio + reference matching; clinical risk functions
     are stubs that throw `ClinicalCalculationDisabledError`.
   - `qcEngine` — Westgard multi-rule evaluation.

4. **Security layer** (`src/security`)
   - `crypto` — AES-256-GCM, PBKDF2, hashing, base64/hex.
   - `session` — in-memory key, lock/unlock, idle timeout.
   - `encryption` — JSON record encrypt/decrypt bound to the session key.

5. **Database layer** (`src/database`)
   - `db` — Dexie schema (versioned, with migration hooks).
   - `encryptedRepo` — generic encrypt-on-write / decrypt-on-read repository.
     Only non-identifying fields are projected into the denormalized `idx`.

## Data flow: write a patient

```
PatientsPage → patientService.registerPatient
  → validate(input)
  → check MRN uniqueness (decrypt all)
  → Patient record built
  → encryptedRepo.putEncrypted(patients, id, patient, projector)
       → encryption.encryptJson(patient)  [AES-256-GCM, fresh IV]
       → db.patients.put({ id, blob, iv, idx:{archived}, updatedAt })
  → auditService.audit('patient', 'register', …)
```

## Encryption model

- **Master key**: derived from the user's master password via PBKDF2-SHA-256
  (200 000 iterations, 16-byte salt). Held only in `session.ts` module state.
- **Per-record encryption**: every sensitive record is serialized to JSON and
  encrypted with AES-256-GCM using a fresh 96-bit random IV. The ciphertext and
  IV are stored; the plaintext is never persisted.
- **Verifier**: a separate PBKDF2 derivation is stored (salt + verifier hex) so
  the master password can be checked on unlock without storing the password or
  the key.
- **Audit events**: summaries may reference patient context, so they are
  encrypted too.

## Routing

HashRouter (`/#/patients`, `/#/samples`, …) is used so the app works on GitHub
Pages subpath hosting without server-side rewrites. The Vite `base` is set to
`/mss/` (overridable via `VITE_BASE_PATH`).

## PWA / offline

`vite-plugin-pwa` generates a service worker that pre-caches the **static app
shell only** (JS, CSS, HTML, icons). Decrypted patient records are never cached.
After the first load the application shell is available offline; patient data is
always read live from IndexedDB.

## Build & deploy

- `npm run build` → `dist/` with `/mss/` asset paths.
- GitHub Actions `deploy.yml` uploads `dist/` as the Pages artifact and deploys
  via `actions/deploy-pages@v4`. No production secrets required.

## Testing strategy

| Layer        | Tests                                             |
|--------------|---------------------------------------------------|
| Crypto       | `tests/unit/crypto.test.ts`                       |
| Session      | `tests/security/session.test.ts`                  |
| Clinical     | `tests/unit/clinicalEngine.test.ts`               |
| QC           | `tests/unit/qcEngine.test.ts`                     |
| GA / maternal| `tests/unit/gestationalAge.test.ts`               |
| DB / persistence | `tests/integration/database.test.ts`          |
| Services     | `tests/integration/{patient,sample,referenceAndResults}.test.ts` |
| Backup       | `tests/security/backup.test.ts`                   |
| Network privacy | `tests/security/networkPrivacy.test.ts`        |

Tests use `fake-indexeddb` and Node's `webcrypto` to run in jsdom.
