# Privacy

M-Screen R is designed so that **patient data never leaves the user's device**.

## What we do

- All patient-identifying records (patients, pregnancies, samples, episodes,
  results, reports, audit) are encrypted with AES-256-GCM **before** they are
  written to IndexedDB.
- Encryption keys are derived from a master password chosen by the user and are
  held only in JavaScript memory while the session is unlocked.
- No patient data is stored in `localStorage` (only the non-secret PBKDF2 salt
  and verifier, which cannot be used to recover the key or the password).
- No patient data appears in URLs (HashRouter keeps routes client-side).
- No patient data is written to console logs.
- No analytics, telemetry, or error-reporting SDKs are included.
- No cloud synchronization. No automatic backup upload. Backups are explicit,
  encrypted, and downloaded by the user.
- The service worker caches only the static application shell — never decrypted
  patient records.
- Real patient information is never included in source code or tests. Tests use
  synthetic data only.

## What we verify

`tests/security/networkPrivacy.test.ts` mocks `globalThis.fetch` and exercises
the core services (patient registration, pregnancy/sample/result creation,
backup creation, report generation). It asserts that **no `fetch` call is made**
during any of these operations.

## Honest limitations

Browser-local storage does **not** protect against every threat. In particular
it does **not** protect against:

- A device compromised by malware that reads browser storage or process memory.
- A malicious browser extension with access to the page DOM or storage APIs.
- An attacker with physical access to an unlocked device.
- Shoulder-surfing of an unlocked session.
- Loss of the master password — encrypted backups become unrecoverable.
- Browser storage being cleared by the user or by browser storage-pressure
  eviction (especially in private/incognito mode).

**Never claim complete privacy without network auditing.** This application has
been audited at the source level and via the network-privacy test suite, but a
full runtime network audit in the deployment environment remains the operator's
responsibility.

## Operator responsibilities

- Run the application over HTTPS (GitHub Pages provides this).
- Keep the operating system and browser up to date.
- Use a strong, memorable master password.
- Store encrypted backups in a separate, access-controlled location.
- Lock the session when stepping away (idle timeout default 15 minutes).
- Subject the deployment to independent clinical validation before clinical use.
