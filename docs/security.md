# Security controls
- AES-256-GCM with fresh 96-bit random IV per encrypted record.
- PBKDF2-HMAC-SHA-256, 310,000 iterations and random 128-bit salt.
- Strict TypeScript, Zod input validation, React text rendering (no raw HTML), CSP and no analytics.
- Local session auto-lock; lock control; encrypted audit records.
- Backup SHA-256 integrity check and format version check.
- Static dependency audit via `npm audit` and Rust audit via `cargo audit` (install cargo-audit separately).

Security review still required before handling identifiable clinical data. A CSP and dependency inventory do not prove absence of all browser/network behavior; inspect the production build and perform an independent penetration test.

## Static-hosting CSP caveat
The app ships a restrictive CSP meta policy. `frame-ancestors` and several other security headers are not enforceable from a meta element; GitHub Pages does not provide arbitrary response-header configuration for a project site. If deployment moves to a host that supports custom headers, set `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and `frame-ancestors 'none'` as HTTP response headers. Do not treat the meta policy as a substitute for host headers.
