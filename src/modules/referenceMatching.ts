import type {Patient,Sample,Marker,ReferenceMedian} from '../types';
export function gestationalDaysAtCollection(patient:Patient,date:string):number|null{
 let baseDate=patient.lmp,baseDays=0;
 if(patient.datingMethod==='Ultrasound'||patient.datingMethod==='Assisted reproduction'){
  if(!patient.ultrasoundDate||!patient.ultrasoundGestationalDays)return null;
  baseDate=patient.ultrasoundDate;baseDays=patient.ultrasoundGestationalDays;
 }
 if(!baseDate||!date)return null;
 const a=new Date(baseDate+'T00:00:00'),b=new Date(date+'T00:00:00');
 if(!Number.isFinite(+a)||!Number.isFinite(+b))return null;
 const days=baseDays+Math.floor((+b-+a)/86400000);
 return days>=1&&days<=300?days:null;
}
export function findMatchingMedians(marker:Marker,sample:Sample,patient:Patient,gestationalDays:number,references:ReferenceMedian[]):ReferenceMedian[]{
 return references.filter(r=>r.marker.toLowerCase()===marker.name.toLowerCase()&&r.unit===marker.unit&&r.status==='Approved'&&Boolean(r.approvedBy?.trim())&&Boolean(r.approvalDate)&&Boolean(r.validationEvidence?.trim())&&(!r.population||r.population===patient.ethnicitySelfReported)&&gestationalDays>=r.gestationalDaysFrom&&gestationalDays<=r.gestationalDaysTo&&(!r.pregnancyType||r.pregnancyType===patient.pregnancyType)&&(!r.fetusCount||r.fetusCount===(patient.fetusCount||1))&&(!r.instrument||r.instrument===marker.instrument)&&(!r.assay||r.assay===marker.assay)&&(!r.specimen||r.specimen===sample.sampleType)&&(!r.effectiveFrom||r.effectiveFrom<=marker.measuredAt)&&(!r.effectiveTo||marker.measuredAt<=r.effectiveTo));
}
