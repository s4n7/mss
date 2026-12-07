# M-Screen R
**Precision. Confidence. Better Screening.**

Privacy-first, local-only prenatal screening laboratory management PWA. The current build supports encrypted patient/sample/marker/QC records, local account unlock, encrypted export/import, PDF data reports, offline app shell, local audit events and a Rust/WASM structural validation interface.

> **Clinical safety:** This software does not calculate MoM or screening risk. All clinical screening interpretation is disabled until an independently validated and appropriately licensed protocol/reference dataset has been supplied and approved. Do not use this build for patient-care decisions.

## Quick start (Windows)
- Install Node.js LTS, Git, Rust stable and wasm-pack.
- `npm install`
- `npm run wasm:build`
- `npm run dev`
- `npm test` and `npm run typecheck`

For full deployment steps, see [docs/deployment.md](docs/deployment.md). See [docs/privacy.md](docs/privacy.md), [docs/security.md](docs/security.md), [docs/clinical-validation.md](docs/clinical-validation.md).

## Privacy architecture
No patient information is sent to any external service by application logic. There is no backend, analytics, telemetry, cloud sync or external authentication. Patient entities and audit events are AES-256-GCM encrypted in IndexedDB. GitHub Pages serves static application assets only. Browser extensions, compromised devices, OS-level access, malicious same-origin code and hosting metadata remain risks; review dependencies/build output before deployment.

## Local account limitations
Account registration is local to one browser profile. There is no centralized account recovery, remote multi-user management or password reset. Losing the encryption password or browser storage can permanently destroy records. Keep and periodically test encrypted backups.

## Tech stack
React, TypeScript, Vite, Tailwind CSS, Dexie/IndexedDB, Web Crypto API, Rust + wasm-bindgen, Vitest, Vite PWA plugin, jsPDF. Dependencies are open-source; review their licenses and current advisories before production deployment.

## Build verification note
The source tree and automated tests are included. In the generation environment, `npm install` timed out while retrieving packages and the Rust/Cargo toolchain was not installed, so a complete dependency-backed build, browser offline test and Rust/WASM compilation could not be executed here. Run the commands above and the CI workflow in a network-enabled development environment before operational use. Do not treat the generated archive as clinically validated or production-certified.


## Reference medians and intermediate ratios

Reference Data supports creating, editing and retiring gestational-day median records with marker, units, source, version, assay, instrument, population, pregnancy type/plurality, specimen matrix, effective dates, reviewer and validation evidence. A record marked Approved must have reviewer, approval date and validation evidence. The Risk Assessment workbench matches only one exact approved median and calculates a transparent unadjusted concentration/median ratio in Rust/WASM. It is not a corrected clinical MoM. Overlapping matches, missing dating, incompatible units or absent references block calculation.

Maternal/pregnancy details include weight, height, self-reported population, diabetes, smoking, conception method/IVF donor age, fetus number, vanished twin/reduction, Rh status, prior pre-eclampsia, chronic hypertension, renal/autoimmune disease, family history, LMP/ultrasound dating, NT, CRL, head circumference, MAP, uterine artery PI and medications. These are recorded locally; no correction factors are applied. Correction-factor metadata can be recorded with source/version and approval evidence, but is deliberately inert until a fully validated correction model is provided.

PDF reports can include clinical context, raw markers and clearly labelled unadjusted intermediate ratios. No clinical risk output is available.


## Rebuild 1.1 clinical data additions

- Expanded maternal and pregnancy profile fields, including dating source, maternal anthropometry, diabetes, smoking, conception/IVF, donor age, fetal number, vanished twin/reduction, Rh status, prior pre-eclampsia, hypertension, renal/autoimmune history, family history, previous aneuploidy/NTD pregnancy, medication exposures, ultrasound markers (NT, CRL, HC, nasal bone, DV PI, tricuspid regurgitation), MAP and uterine artery PI.
- Expanded analyte list to include total hCG, PlGF, ITA and amniotic-fluid AFP in addition to common serum markers.
- Added median edit/retire controls and strict approval-evidence requirements.
- Added a correction-factor registry for traceability. Factors remain inert and are not applied.
- Added synthetic reference-matching and raw-ratio interface tests.

## Streamlit portal deployment

This repository also includes a Streamlit **portal** (`streamlit_app.py`). It embeds the existing React application from GitHub Pages; it does not convert patient workflows into Streamlit widgets or send patient records to Python. Deploy the React app to GitHub Pages first, then deploy `streamlit_app.py` on Streamlit Community Cloud and set the `MSCREENR_APP_URL` secret to the GitHub Pages HTTPS URL. See [docs/streamlit-deployment.md](docs/streamlit-deployment.md) for setup and privacy verification.

Because the embedded app is cross-origin, browser privacy controls may partition iframe storage. Test persistence using synthetic data; use the direct-open link for first-party browser storage if needed. Do not enter real patient data until a privacy/security review and clinical validation are complete.
