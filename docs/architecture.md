# Architecture
M-Screen R is a static React/TypeScript PWA. Patient records, samples, markers, QC records and audit events are encrypted client-side before being persisted in IndexedDB via Dexie. No application server exists. Local authentication derives a non-extractable AES-256-GCM key using PBKDF2-SHA-256 (310,000 iterations) and a per-install random salt. The Rust/WASM crate exposes structural input validation only. Clinical MoM and risk calculation functions explicitly return disabled errors.

## Trust boundaries
- Static hosting serves application assets only. GitHub Pages receives ordinary static asset requests; no patient data is sent in URLs, headers, forms or API payloads.
- Browser and operating-system storage, browser extensions, compromised devices, malicious same-origin scripts and hosting supply-chain compromise remain in the threat model.
- PWA offline cache stores app code, not patient plaintext. IndexedDB contains encrypted records plus minimal account KDF metadata.
- External web fonts have been intentionally excluded; all runtime dependencies are bundled.
