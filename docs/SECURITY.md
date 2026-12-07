# Security

## Threat model

M-Screen R protects **data at rest** (in the browser's IndexedDB) and **data in
transit** (there is no transit — nothing is sent anywhere). It does not protect
against a compromised device, a malicious browser extension, or an attacker with
memory access while the session is unlocked.

## Cryptography

| Purpose                | Primitive                          | Parameters                          |
|------------------------|------------------------------------|------------------------------------|
| Key derivation         | PBKDF2 (Web Crypto)                | SHA-256, 200 000 iterations, 16-byte salt |
| Record encryption      | AES-256-GCM (Web Crypto)           | 96-bit random IV per record        |
| Backup encryption      | AES-256-GCM + PBKDF2 (independent) | same params, independent password  |
| Integrity              | SHA-256 payload hash (backup)      | verified on restore                |
| Password check         | PBKDF2 verifier (constant-time eq) | stored as hex, not the password    |

All cryptographic operations use the browser's native `crypto.subtle`. No custom
crypto is implemented.

## Key management

- The master key is derived from the master password on unlock and held in the
  `session` module's in-memory variable. It is never persisted.
- `lock()` clears the in-memory key and notifies listeners (UI returns to the
  lock screen).
- Idle timeout (default 15 minutes, clamped to a 30-second minimum) calls
  `checkSessionTimeout()` which locks the session.
- User login passwords are stored as PBKDF2 verifiers (salt + derived bits),
  never as plaintext.

## Backup / restore

- The backup file (`.msrb`) is a JSON envelope: `{ format, version, schemaVersion,
  kdf:{...}, ciphertext, iv, payloadHash, recordCount }`.
- The backup password is **independent** of the master password.
- Restore verifies the password (decryption fails on wrong password), the
  payload hash (integrity), and the schema version (compatibility).
- Duplicate-restore protection: restore is refused if the database already
  contains records, unless explicitly overridden.
- **Loss of the backup password makes the backup unrecoverable.** There is no
  escrow, no recovery path, no backdoor.

## Access control (local)

Local user accounts have roles: `administrator`, `technologist`, `reviewer`,
`readonly`. These are **local-only** role controls — they are **not** equivalent
to enterprise identity management, SSO, or network authentication. Anyone with
access to the unlocked browser session can act within the application.

## Audit trail

Every meaningful action is recorded as an encrypted audit event (category,
action, actor, summary, severity, timestamp). Audit events are encrypted at rest
because summaries may reference patient context. The audit trail is local and
immutable-by-convention (the application does not expose deletion).

## What is explicitly NOT done

- No plaintext passwords or keys are ever stored.
- No patient data in `localStorage`, URLs, or logs.
- No telemetry, analytics, or automatic uploads.
- No cloud sync.
- No caching of decrypted records in the service worker.
- No real patient data in source or tests.

## Reporting a security issue

This is a research/workflow tool. If you find a vulnerability, open an issue on
the source repository. Do not include real patient data in any report.
