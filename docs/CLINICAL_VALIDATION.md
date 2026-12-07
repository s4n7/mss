# Clinical validation

## Status: user-parameterized risk engine — NOT clinically validated

M-Screen R now includes a **fully user-parameterized risk calculation engine**
(Benetech-PRA-style): the laboratory supplies the reference medians, correction
factors, likelihood-ratio (LR) distributions, and prior-risk tables, and the
engine produces a calculated posterior risk. The engine performs **no I/O and
invents no parameters** — with nothing configured it returns a
`configured: false` result instead of a number.

The application itself is **not clinically validated** and has not been
compared to or approved as equivalent to Benetech PRA or any other proprietary
screening platform. Independent clinical validation of the parameters you
supply is required before clinical use.

## What is implemented

### Workflow
- Patient, pregnancy, sample, and screening-episode registration.
- Configurable biomarkers (PAPP-A, free beta-hCG, total hCG, AFP, uE3,
  inhibin-A, PlGF, ITA, amniotic-fluid AFP, plus laboratory-configured markers).
- Reference dataset registration with CSV import, approval, retirement,
  versioning.
- Result entry, technical review, authorization, amendment (previous authorized
  versions preserved).
- Quality control with configurable Westgard rules and Levey-Jennings charts.
- Locally generated printable reports that include the calculated risk.

### Risk engine (`src/domain/riskEngine.ts`)
Pure, no-I/O pipeline per condition:

```
rawRatio       = measured / referenceMedian
correctedMoM   = rawRatio × correctionFactor   (factor = 1 if none active)
log10MoM       = log10(correctedMoM)
LR_marker      = f_aff(log10MoM) / f_unaff(log10MoM)   (Gaussian densities)
combinedLR     = ∏ LR_marker   (markers assumed conditionally independent)
priorOdds      = priorRisk / (1 - priorRisk)
posteriorOdds  = priorOdds × combinedLR
posteriorRisk  = posteriorOdds / (1 + posteriorOdds)
```

Supported conditions: trisomy 21, trisomy 18, trisomy 13, Turner, sex
chromosome, neural tube defect, pre-eclampsia, custom.

### User-supplied parameters (all stored locally, all audited)
- **Reference medians** — per marker, unit, specimen, GA, pregnancy type, fetal
  count, instrument, assay. Only `approved` datasets are matched. No
  interpolation/extrapolation across GA; closest available is used with a
  warning.
- **Correction factors** — multiplicative factor per marker (with optional
  weight-band lookup). Inactive by default; activated explicitly.
- **LR distributions** — Gaussian on log10(MoM) per marker × condition
  (affected μ/σ, unaffected μ/σ).
- **Prior-risk tables** — bilinear interpolation over (maternal age, GA). One
  active table per condition. No extrapolation outside the table range.

### Reference matching rules (unchanged, strict)
`matchReferenceMedian()` enforces marker, unit, specimen, pregnancy type, fetal
count, instrument, assay, dataset approval status, and effective dates. The
closest available `gaDays` is selected; no extrapolation.

## What the engine never does
- It does not invent medians, LR parameters, prior risks, or correction
  factors — all are user-supplied.
- It does not extrapolate prior risk outside the supplied table range.
- It does not interpolate reference medians across GA (closest available only,
  with a warning).
- It does not reproduce any proprietary algorithm — the Gaussian-LR /
  odds-combination methodology is the standard published multianalyte serum
  screening approach, parameterized entirely by the laboratory.

## Legacy stubs
The historical "disabled" function stubs in `clinicalEngine.ts`
(`trisomy21Risk`, etc.) remain only to preserve the public API; they now
redirect to the risk engine rather than throwing unconditionally. New code
should import from `riskEngine.ts` / `riskService.ts` directly.

## Validation pathway (before any clinical use)
To validate a deployment for clinical use:
1. Obtain validated reference medians for your population/instrument/assay and
   register them as approved datasets.
2. Obtain validated LR distribution parameters and prior-risk tables from
   peer-reviewed sources or your own validation study, and register them.
3. Obtain validated correction factors and register them (with sources and
   validation evidence).
4. Run a clinical validation against an approved reference set; document
   sensitivity, specificity, and screen-positive rate.
5. Obtain regulatory approval as required in the deployment jurisdiction.
6. Document the configuration and the validation in your quality system.

Until all of the above is complete for your specific parameters, the calculated
risks must be treated as workflow outputs, not clinical results.
