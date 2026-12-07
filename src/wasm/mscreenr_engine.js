// Development fallback. `npm run wasm:build` replaces this file with wasm-bindgen output.
export default async function init(){return undefined;}
export function validate_measurement(value,unit,gestational_days){if(!Number.isFinite(value)||value<=0)throw new Error('Measurement must be finite and positive.');if(!Number.isInteger(gestational_days)||gestational_days<1||gestational_days>300)throw new Error('Gestational day must be between 1 and 300.');if(!unit||unit.trim().length>32)throw new Error('Valid unit label required.');return {valid:true,value,unit,gestational_days,clinical_interpretation:'NOT PROVIDED — validation only'};}
export function engine_status(){return 'VALIDATION AND UNADJUSTED RATIO ONLY — corrected clinical MoM and risk disabled.';}

export function convert_units(value,from,to){const g={'ng/mL':'mass-volume','µg/L':'mass-volume','ug/L':'mass-volume','pg/mL':'mass-volume-small','ng/L':'mass-volume-small','mg/L':'mass-volume-large','µg/mL':'mass-volume-large','ug/mL':'mass-volume-large','IU/L':'activity-volume','mIU/mL':'activity-volume'};if(!Number.isFinite(value)||!g[from]||g[from]!==g[to])throw new Error('Unsupported or incompatible units.');return value;}

export function raw_marker_median_ratio(measured,median){if(!Number.isFinite(measured)||measured<=0||!Number.isFinite(median)||median<=0)throw new Error('Measured value and reference median must be finite and positive.');const ratio=measured/median;if(!Number.isFinite(ratio))throw new Error('Ratio overflow; verify input values.');return ratio;}
