# Changelog

All notable changes to M-Screen R are documented here.
This project follows [Keep a Changelog](https://keepachangelog.com/) principles.

## [1.1.0] — 2026-12-07

### Added
- **User-parameterized risk calculation engine** (`src/domain/riskEngine.ts`),
  Benetech-PRA-style. The laboratory supplies all statistical parameters; the
  engine computes raw ratio → corrected MoM → log10 MoM → per-marker likelihood
  ratio (Gaussian densities) → combined LR → prior odds → posterior odds →
  posterior risk ("1 in N"). Returns `configured: false` when any required
  parameter is missing — never invents numbers.
- Supported conditions: trisomy 21/18/13, Turner, sex chromosome, neural tube
  defect, pre-eclampsia, custom.
- **Risk config module** (UI + service): LR distributions (affected/unaffected
  Gaussian μ, σ per marker × condition), prior-risk tables with CSV import and
  bilinear interpolation over (maternal age, GA), screening protocols.
- **Risk calculator module** (UI): pick an episode, select conditions, compute
  and view the full pipeline (raw ratio, correction applied, corrected MoM,
  log10 MoM, per-marker LR, combined LR, prior risk, posterior odds, posterior
  risk, risk ratio) with per-marker and per-condition warnings.
- **Correction factors now applied by the engine**: multiplicative factor per
  marker with optional weight-band lookup, stored in `parametersJson`. The
  Correction factors UI gained a structured factor editor. Factors remain
  inactive by default (clinical safety).
- Risk calculations persisted encrypted (`riskCalculations` table); latest
  result per condition retrievable per episode.
- Reports now include the calculated risk section (per-condition prior/LR/
  posterior + per-marker pipeline), or an explicit "no calculated risk
  available" notice.
- Database schema bumped to **v2** (adds `lrDistributions`, `priorRiskTables`,
  `screeningProtocols`, encrypted `riskCalculations`). Backup/restore updated
  to carry the new tables.
- `.htaccess` for XAMPP/Apache (MIME types, cache headers, fallback, security
  headers).

### Changed
- **Hosting target changed from GitHub Pages to local XAMPP.** Default Vite
  `base` is now `./` (relative) so the build drops into any `htdocs` subfolder.
  The GitHub Pages deploy workflow was removed; CI now only lints/type-checks/
  tests/builds. See [docs/DEPLOYMENT.md](DEPLOYMENT.md).
- The legacy "disabled" clinical stubs in `clinicalEngine.ts` now redirect to
  the risk engine rather than throwing unconditionally (the public API is
  preserved; new code should use `riskEngine`/`riskService`).
- Tests: 132 total (added risk-engine unit tests and risk-service integration
  tests covering full pipeline, unconfigured states, correction-factor
  application, multi-condition, and persistence).

### Removed
- `.github/workflows/deploy.yml` (GitHub Pages deployment) — replaced by local
  XAMPP hosting.

## [1.0.0] — 2026-12-07

### Added
- Initial release of M-Screen R, a local-first prenatal biochemical screening
  laboratory platform.
- Static-first architecture: React 18 + TypeScript (strict) + Vite 5 + Tailwind
  CSS, served from GitHub Pages subpath `/mss/`.
- Encrypted local database (Dexie / IndexedDB, AES-256-GCM, PBKDF2-SHA-256 at
  200 000 iterations). Sensitive records encrypted at rest; in-memory session
  key with lock/unlock and idle timeout.
- Modules: Dashboard, Patients, Pregnancies, Samples, Screening, Laboratory
  results, Biomarkers, Reference data, MoM workbench, Correction factors,
  Quality control, Reports, Audit, Settings.
- Clinical engine: raw ratio (`measured / reference median`) computation with
  explicit non-MoM labelling; strict reference-matching (marker, unit, specimen,
  pregnancy type, fetal count, instrument, assay, approval status, effective
  dates, closest-GA without extrapolation).
- Disabled clinical functions (corrected MoM, aneuploidy / trisomy 21/18/13 /
  pre-eclampsia risk, likelihood ratios, final risk classification) — throw
  `ClinicalCalculationDisabledError`; documented in CLINICAL_VALIDATION.md.
- QC engine: configurable Westgard rules (1-2s, 1-3s, 2-2s, R-4s, 4-1s, 10x)
  with Levey-Jennings charts. Limits user-supplied, never invented.
- Encrypted backup / restore (`.msrb` envelope): PBKDF2 + AES-256-GCM, payload
  hash integrity check, schema-version compatibility, duplicate-restore
  protection.
- PWA: manifest + service worker caching the static app shell only (never
  decrypted patient records).
- GitHub Actions: CI (lint, typecheck, tests, build, verify) and Pages deploy.
- Documentation: README, ARCHITECTURE, PRIVACY, SECURITY, CLINICAL_VALIDATION,
  DATABASE, DEPLOYMENT, USER_GUIDE.
- Test suite (Vitest + fake-indexeddb): 104 tests across crypto, session,
  clinical engine, QC, gestational age, database persistence, patient/sample/
  reference/result services, backup/restore, and network privacy.

### Security
- No patient data in localStorage, URLs, console logs, or service-worker cache.
- No telemetry, analytics, cloud sync, or automatic uploads.
- No real patient data in source or tests (synthetic data only).
- Network-privacy test asserts no `fetch` calls during core operations.

### Known limitations
- Browser-local storage does not protect against a compromised device, malicious
  browser extension, or attacker with memory access to an unlocked session.
- Loss of the master / backup password makes encrypted data unrecoverable.
- Clinical risk calculations are disabled pending validated, licensed
  algorithms; the application is not clinically validated and is not equivalent
  to Benetech PRA or any proprietary screening platform.
