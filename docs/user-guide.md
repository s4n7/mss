# User guide
1. Install current Node.js LTS, Rust stable and wasm-pack.
2. Run `npm install`, then `npm run wasm:build`, then `npm run dev`.
3. Create a local account using a strong unique passphrase (12+ characters; a longer phrase is recommended). The app cannot recover it.
4. Register patients, accession samples, enter marker measurements, verify entries and maintain QC records.
5. Use Reports to generate local PDF data summaries. No clinical interpretation is generated.
6. Export encrypted backups regularly and test restoration on a separate browser profile before relying on them.
7. Lock the app when unattended. Browser storage deletion, device loss or password loss can cause permanent data loss.


## Reference median setup and intermediate ratio
1. Open Reference Data and add a median for the exact marker, unit and gestational-day range from an approved laboratory source.
2. Add assay, instrument, population, pregnancy type, plurality, specimen, effective dates, source and version.
3. Only mark it Approved after a qualified reviewer records an approval date and validation evidence. The status is an administrative control, not proof of validity.
4. Verify the patient dating method and maternal/pregnancy context, register a sample and enter the marker result. A second authorized reviewer must verify the marker.
5. In Risk Assessment, select the sample and verified marker. The workbench requires exactly one matching approved median. It calculates measured value / median using the local Rust/WASM engine and stores the unadjusted ratio in the encrypted vault.
6. Do not treat this value as a corrected clinical MoM. No maternal correction, likelihood ratio or screening risk is calculated.

Correction-factor entries are metadata-only and are not applied. Never enter guessed reference medians or factors.
