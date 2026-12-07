use serde::Serialize;
#[derive(Serialize)]pub struct ValidationResult{pub valid:bool,pub value:f64,pub unit:String,pub gestational_days:u16,pub clinical_interpretation:&'static str}
