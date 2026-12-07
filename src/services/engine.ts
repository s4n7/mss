import init,{validate_measurement,engine_status,convert_units,raw_marker_median_ratio} from '../wasm/mscreenr_engine.js';
let ready:Promise<unknown>|null=null;
export async function validateWithRust(value:number,unit:string,gestationalDays:number){ready??=init();await ready;return validate_measurement(value,unit,gestationalDays);}
export async function rustEngineStatus(){ready??=init();await ready;return engine_status();}

export async function convertWithRust(value:number,from:string,to:string){ready??=init();await ready;return convert_units(value,from,to);}

export async function rawRatioWithRust(measured:number,median:number){ready??=init();await ready;return raw_marker_median_ratio(measured,median);}
