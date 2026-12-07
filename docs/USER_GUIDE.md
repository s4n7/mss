# User guide

M-Screen R is a local-first prenatal screening laboratory platform. Everything
runs in your browser; no data leaves your device.

## First-time setup

1. Open the deployed application.
2. The lock screen prompts you to choose a **master password** (min 8 chars).
   This password protects the encrypted local database. **It cannot be
   recovered if lost.** Store it safely.
3. On initialization, default biomarkers and a default instrument/assay are
   seeded. No reference medians are seeded — those must come from validated,
   approved datasets.
4. Go to **Settings → Users** and create your first local user account (you will
   use these credentials to sign in on subsequent visits).

## Signing in

Enter your local username and password. The master password unlocks the data
encryption key; the user credentials authenticate you locally. The session locks
automatically after the idle timeout (default 15 minutes, configurable in
Settings → Session).

## Modules

### Dashboard
Live statistics derived from local records: active patients, pregnancies,
samples, pending lab work, completed tests, pending approvals, QC rejections
(30d), and recent activity.

### Patients
Register, search, edit, and archive patients. Each patient has a unique MRN.
Click a patient to view their pregnancies and samples. Archived patients are
hidden from the active list but records are preserved.

### Pregnancies
Create pregnancies per patient. Capture maternal info (age, weight, height,
BMI, smoking, diabetes, IVF, conception), gestational-age source (LMP,
ultrasound CRL/BPD, IVF transfer, manual), and pregnancy type/fetal count.
**The gestational-age source is never silently replaced** — changing it
requires explicit approval (Approve GA button).

### Samples
Register samples with unique accession numbers. Track status: registered →
received → in_progress → completed (or rejected/cancelled). Capture instrument,
assay, reagent lot, operator, repeat/dilution flags.

### Screening
Create screening episodes (first trimester, second trimester, double/triple/
quadruple marker, integrated, sequential, ONTD, pre-eclampsia). Move episodes
through pending → in_progress → technically_reviewed → authorized. **Workflow
tracking only — no risk calculation.**

### Laboratory results
Per sample, enter results for biomarkers. The system attempts to find an
approved reference median and computes the **raw ratio** (labelled "not
clinically corrected MoM"). Results flow: entered → technically_reviewed →
authorized. Authorized results can be **amended** — a new version is created and
the previous authorized version is preserved in the amendment history.

### Biomarkers
Add, activate/deactivate, and edit configurable biomarkers (units, specimen,
category).

### Reference data
Register reference datasets (marker, unit, specimen, population, source,
validation evidence). Import gestational-age-specific medians via CSV (header
`gaDays,medianValue`). Approve / retire datasets with versioning. **Only
approved datasets are used in matching.** No medians are seeded — supply your
own validated datasets.

### MoM workbench
Pick a biomarker, enter a measured value and gestational age, and compute the
raw ratio against an approved reference median. The result is explicitly
labelled as a raw ratio, not a clinical MoM. Warnings appear for unit
mismatches, non-exact GA, etc.

### Correction factors
Register correction factors (weight, smoking, diabetes, IVF, population, other)
with a multiplicative factor, source, validation evidence, and approval status.
**All factors are inactive by default.** When activated, the risk engine
multiplies the raw ratio by the factor to obtain the corrected MoM. Weight-band
lookups are supported via the parameters JSON.

### Risk config
Configure the statistical parameters the risk engine consumes (all
user-supplied, all stored locally):
- **LR distributions** — Gaussian on log10(MoM) per marker × condition
  (affected μ/σ, unaffected μ/σ).
- **Prior-risk tables** — create a table per condition, then import points via
  CSV (header `maternalAge,gaDays,risk`). Only one table is active per
  condition. The engine bilinearly interpolates within the table and refuses
  extrapolation outside it.
- **Protocols** — optional groupings of markers per workflow/condition.

Nothing here is seeded. With no configuration the Risk calculator returns
`configured: false` for each condition.

### Risk calculator
Pick a screening episode, select the conditions to compute (trisomy 21/18/13,
Turner, sex chromosome, neural tube defect, pre-eclampsia, custom), and click
**Compute risk**. The engine runs the full pipeline and shows, per condition:
prior risk, combined LR, posterior odds, posterior risk, and the "1 in N" risk
ratio, plus a per-marker table (measured, reference median, raw ratio,
correction applied, corrected MoM, log10 MoM, LR) and any warnings. Use **Load
latest** to retrieve previously stored results. Each calculation is persisted
(encrypted) and appears in the printable report.

### Quality control
Define QC controls (marker, level, target mean, SD, unit, lot). Record
observations — the system evaluates Westgard rules (1-2s, 1-3s, 2-2s, R-4s,
4-1s, 10x) and shows a Levey-Jennings chart. **Limits are user-supplied; the
system never invents QC limits.**

### Reports
Generate a printable screening report for an episode. The report contains
patient (initials only), pregnancy, sample, episode, results with raw ratios,
and the **calculated risk** section (per-condition prior/LR/posterior and the
per-marker pipeline), or an explicit notice if risk has not been computed. Use
"Print / PDF" to print or save as PDF via the browser.

### Audit
A local, encrypted, time-stamped log of every meaningful action (registration,
status changes, backups, etc.).

### Settings
- **Lab profile**: name, code, contact.
- **Instruments / Assays / Reagent lots**: configuration.
- **Users**: create/disable local users, reset passwords.
- **Session**: idle timeout.
- **Backup / restore**: download an encrypted `.msrb` backup; restore from a
  pasted backup (duplicate-protected).
- **About**: application version, schema version, encryption parameters.

## Backup and restore

1. Settings → Backup / restore → enter a backup password (min 8 chars, independent
   of your master/login password) → **Download backup**. A `.msrb` file is
   saved.
2. To restore: paste the backup JSON, enter the backup password, click
   **Restore**. Restore is refused if the database already contains records
   (clear data first if needed).
3. **If you lose the backup password, the backup is unrecoverable.**

## Clinical safety

Throughout the application, raw ratios are labelled
*"Raw measured/reference-median ratio — not clinically corrected MoM."*
Clinical risk calculations are disabled. See
[CLINICAL_VALIDATION.md](CLINICAL_VALIDATION.md).
