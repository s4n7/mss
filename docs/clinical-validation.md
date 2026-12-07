# Clinical validation and calculation status

## Available intermediate calculation
The application can calculate an **unadjusted measured-concentration/reference-median ratio** only when exactly one approved local median matches marker, unit, gestational day, pregnancy type/plurality (when specified), instrument (when specified), and effective date. Formula: measured concentration divided by matched median. The operation is implemented in the Rust/WASM engine and is labelled intermediate-only. It is not a corrected clinical MoM and must not be used for patient-care decisions.

## Disabled clinical functions
No corrected MoM, likelihood ratio, trisomy risk, open neural tube defect risk, pre-eclampsia risk, screen-positive classification, cutoff, or clinical interpretation is generated. No reference values are bundled.

## Data captured for future validation
The local profile can record maternal age/demographics, weight, height, self-reported population, diabetes, smoking, conception/IVF and donor age, fetal number, vanished twin/reduction, Rh status, previous pre-eclampsia, chronic hypertension, renal/autoimmune disease, family history, dating method, LMP/ultrasound gestational age, NT, CRL, head circumference, mean arterial pressure, uterine artery PI, medications, assay/instrument, specimen, reference cohort, effective dates and approval evidence. Recording these factors does not apply corrections.

## Activation requirements
Activation requires a documented, independently validated and appropriately licensed protocol; version-controlled reference data; target-population applicability; units and assay/instrument traceability; exact correction-factor definitions; analytical and clinical validation; local quality-management approval; independent verification; change control; and authorized reviewer sign-off. Do not copy proprietary Benetech equations or infer undocumented factors.

The Benetech PRA public product description lists flexible medians, laboratory panels, maternal-factor options, ultrasound markers and QC reports; those are feature-level references only and do not disclose the proprietary equations. See https://www.benetech.com/benetech-pra/. For general screening workflow and laboratory QA context, consult the applicable national programme guidance and peer-reviewed clinical guidance, for example https://www.gov.uk/government/publications/fetal-anomaly-screening-programme-handbook and https://m.jkms.kr/DOIx.php?id=10.3346/jkms.2021.36.e27.

The application is not a medical device and must not be used to make patient-care decisions in its current state.
