const groups:Record<string,{dimension:string;factor:number}>={
  'ng/mL':{dimension:'mass-volume',factor:1},'µg/L':{dimension:'mass-volume',factor:1},'ug/L':{dimension:'mass-volume',factor:1},
  'pg/mL':{dimension:'mass-volume-small',factor:1},'ng/L':{dimension:'mass-volume-small',factor:1},
  'mg/L':{dimension:'mass-volume-large',factor:1},'µg/mL':{dimension:'mass-volume-large',factor:1},'ug/mL':{dimension:'mass-volume-large',factor:1},
  'IU/L':{dimension:'activity-volume',factor:1},'mIU/mL':{dimension:'activity-volume',factor:1}
};
export function convertUnitValue(value:number,from:string,to:string){if(!Number.isFinite(value))throw new Error('Value must be finite.');const a=groups[from],b=groups[to];if(!a||!b||a.dimension!==b.dimension)throw new Error('Conversion is not supported: units are unknown or dimensionally incompatible.');return value*a.factor/b.factor;}
export const supportedUnitPairs=Object.keys(groups);
