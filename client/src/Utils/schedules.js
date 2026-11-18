import { validDate } from './programs.js';
export function shiftMonth(month,offset){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return month;const date=new Date(`${month}-01T00:00:00Z`);date.setUTCMonth(date.getUTCMonth()+offset);return date.toISOString().slice(0,7);}
export function monthCells(month){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!validDate(`${month}-01`))return[];
 const first=new Date(`${month}-01T00:00:00Z`);first.setUTCDate(1-first.getUTCDay());
 return Array.from({length:42},(_,index)=>{const day=new Date(first);day.setUTCDate(day.getUTCDate()+index);const date=day.toISOString().slice(0,10);return{date,inMonth:date.startsWith(month)};});
}
export function summarizeMonth(month,getEvents){return monthCells(month).map(cell=>{const events=getEvents(cell.date);return{...cell,programCount:events.filter(row=>row.kind==='program').length,facilityCount:events.filter(row=>row.kind==='facility').length,availableSlots:events.filter(row=>row.kind==='facility').reduce((sum,row)=>sum+row.slots.filter(slot=>slot.available).length,0)};});}
