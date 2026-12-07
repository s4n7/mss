declare const init: () => Promise<unknown>;
export default init;
export function validate_measurement(value:number,unit:string,gestational_days:number):unknown;
export function engine_status():string;

export function convert_units(value:number,from:string,to:string):number;

export function raw_marker_median_ratio(measured:number,median:number):number;
