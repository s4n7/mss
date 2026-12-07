mod errors;mod models;mod units;mod validation;mod mom;mod calculations;
use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub fn validate_measurement(value:f64,unit:&str,gestational_days:u16)->Result<JsValue,JsValue>{let result=validation::validate_measurement(value,unit,gestational_days).map_err(|e|JsValue::from_str(&e))?;serde_wasm_bindgen::to_value(&result).map_err(|e|JsValue::from_str(&e.to_string()))}
#[wasm_bindgen]
pub fn raw_marker_median_ratio(measured:f64,median:f64)->Result<f64,JsValue>{mom::raw_marker_median_ratio(measured,median).map_err(|e|JsValue::from_str(&e))}
#[wasm_bindgen]
pub fn convert_units(value:f64,from:&str,to:&str)->Result<f64,JsValue>{units::convert(value,from,to).map_err(|e|JsValue::from_str(&e))}
#[wasm_bindgen]
pub fn engine_status()->String{"VALIDATION_AND_UNADJUSTED_RATIO_ONLY: corrected clinical MoM and risk algorithms are disabled until validated protocols, correction models and reference datasets are supplied.".into()}
#[cfg(test)]mod tests{use super::*;#[test]fn rejects_nan(){assert!(validation::validate_measurement(f64::NAN,"IU/L",80).is_err());}#[test]fn accepts_positive_measurement(){assert!(validation::validate_measurement(1.2,"IU/L",80).is_ok());}#[test]fn rejects_bad_gestational_days(){assert!(validation::validate_measurement(1.2,"IU/L",0).is_err());}#[test]fn clinical_mom_is_disabled(){assert!(mom::clinical_mom(mom::MomInput{measured:1.0,median:1.0,gestational_days:80,protocol_version:"unconfigured".into()}).is_err());}#[test]fn clinical_risk_is_disabled(){assert!(calculations::calculate_risk(&[1.0],"unconfigured").is_err());}#[test]fn exact_unit_conversion(){assert_eq!(units::convert(2.0,"ng/mL","µg/L").unwrap(),2.0);}#[test]fn rejects_incompatible_units(){assert!(units::convert(2.0,"ng/mL","IU/L").is_err());}}
