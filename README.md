# M-Screen R

**Local-first prenatal biochemical screening laboratory platform.**

M-Screen R is a static-first, browser-only application for prenatal biochemical
screening laboratory workflow management **and risk calculation**. It runs
entirely in the browser after static assets load — no backend, no cloud
database, no telemetry. All patient data is encrypted with AES-256-GCM and
stored locally in IndexedDB. It is hosted locally on **XAMPP** (no cloud
deployment).

> **Clinical status:** The risk engine is **fully user-parameterized**
> (Benetech-PRA-style): the laboratory supplies the reference medians,
> correction factors, likelihood-ratio distributions, and prior-risk tables, and
> the engine produces a calculated posterior risk. With nothing configured it
> returns `configured: false` rather than inventing numbers. The application
> itself is **not clinically validated** and must be independently validated
> with your own parameters before clinical use. See
> [docs/CLINICAL_VALIDATION.md](docs/CLINICAL_VALIDATION.md).

## Hosting

- **Local XAMPP** (Apache serves the static build from `htdocs`). No cloud
  deployment. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- Source repository: https://github.com/s4n7/mss

## Quick start (development)

```bash
npm ci
npm run dev        # local dev server
npm test           # run the Vitest suite
npm run lint       # ESLint
npm run typecheck  # TypeScript strict checks
npm run build      # production build → dist/  (relative base, XAMPP-ready)
```

## Tech stack

- React 18 + TypeScript (strict)
- Vite 5 (relative `base` for XAMPP subfolder hosting)
- Tailwind CSS 3
- Dexie.js / IndexedDB
- Web Crypto API (AES-256-GCM, PBKDF2-SHA-256, 200k iterations)
- Vitest + React Testing Library
- vite-plugin-pwa (service worker for offline app shell)
- GitHub Actions CI (lint/typecheck/test/build)

## Modules

Dashboard · Patients · Pregnancies · Samples · Screening · Laboratory results ·
Biomarkers · Reference data · MoM workbench · Correction factors · Quality
control · **Risk calculator** · **Risk config** · Reports · Audit · Settings.

## Risk calculation (Benetech-PRA-style)

The risk engine (`src/domain/riskEngine.ts`) computes, per condition:

```
rawRatio → correctedMoM → log10MoM → marker LR → combined LR
         → prior odds → posterior odds → posterior risk ("1 in N")
```

All parameters are user-supplied and stored locally:

| Parameter          | Where configured              |
|--------------------|-------------------------------|
| Reference medians  | Reference data module         |
| Correction factors | Correction factors module     |
| LR distributions   | Risk config module            |
| Prior-risk tables  | Risk config module (CSV)      |

Supported conditions: trisomy 21/18/13, Turner, sex chromosome, neural tube
defect, pre-eclampsia, custom. See [docs/CLINICAL_VALIDATION.md](docs/CLINICAL_VALIDATION.md).

## Privacy & security

- All patient-identifying records are encrypted before they reach IndexedDB.
- Encryption keys are derived from a user-chosen master password and held only
  in memory for the duration of an unlocked session.
- No patient data is ever transmitted off the device (verified by network-privacy
  tests).
- Encrypted backups (`.msrb`) use an independent password and AES-256-GCM.

Browser-local storage does **not** protect against a compromised device. See
[docs/PRIVACY.md](docs/PRIVACY.md) and [docs/SECURITY.md](docs/SECURITY.md) for
an honest statement of limitations.

## Documentation

- [ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [PRIVACY.md](docs/PRIVACY.md)
- [SECURITY.md](docs/SECURITY.md)
- [CLINICAL_VALIDATION.md](docs/CLINICAL_VALIDATION.md)
- [DATABASE.md](docs/DATABASE.md)
- [DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [USER_GUIDE.md](docs/USER_GUIDE.md)
- [CHANGELOG.md](docs/CHANGELOG.md)

## License

MIT. This software is provided for laboratory workflow development, subject to
independent clinical validation before any clinical deployment.
