import type {Protocol} from '../types';
export const protocols:Protocol[]=[
{id:'first-trimester',name:'First trimester screening',trimester:'First',enabled:false,version:'Not configured',notes:'Requires independently validated/licensed algorithm and reference dataset.'},
{id:'second-trimester',name:'Second trimester screening',trimester:'Second',enabled:false,version:'Not configured',notes:'Clinical risk disabled pending validation.'},
{id:'triple',name:'Triple marker screening',trimester:'Second',enabled:false,version:'Not configured',notes:'Clinical risk disabled pending validation.'},
{id:'quad',name:'Quadruple marker screening',trimester:'Second',enabled:false,version:'Not configured',notes:'Clinical risk disabled pending validation.'},
{id:'integrated',name:'Integrated screening',trimester:'Combined',enabled:false,version:'Not configured',notes:'Requires approved first and second trimester protocols.'},
{id:'sequential',name:'Sequential screening',trimester:'Combined',enabled:false,version:'Not configured',notes:'Clinical risk disabled pending validation.'},
{id:'ontd',name:'Open neural tube defect screening',trimester:'Second',enabled:false,version:'Not configured',notes:'Requires validated AFP interpretation protocol.'},
{id:'preeclampsia',name:'Pre-eclampsia screening',trimester:'First/Second',enabled:false,version:'Not configured',notes:'Requires validated maternal factors, measurements and algorithm.'}];
export const markers=['PAPP-A','Total hCG','Free beta-hCG','AFP','Unconjugated estriol','Inhibin-A','Placental growth factor (PlGF)','Invasive trophoblast antigen (ITA)','Amniotic fluid AFP'];
