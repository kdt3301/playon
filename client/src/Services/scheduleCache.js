import { monthCells,summarizeMonth } from '../Utils/schedules.js';
// Public events only. Invalidate on ANY data/center revision and the 30s clock tick.
export function createScheduleCache({getEvents,getRevision,getCenterRevision,now=()=>Date.now()}){
 let revision,centers,tick,months=new Map(),days=new Map();
 function check(){const next=getRevision(),nextCenters=getCenterRevision(),nextTick=Math.floor(now()/30000);if(next!==revision||nextCenters!==centers||nextTick!==tick){revision=next;centers=nextCenters;tick=nextTick;months=new Map();days=new Map();}}
 function day(centerId,date,type='all'){check();const key=JSON.stringify([centerId,date,type]);if(!days.has(key)){if(days.size>=400)days.clear();days.set(key,getEvents(centerId,date,type));}return days.get(key);}
 return {day,month(centerId,month,type='all'){check();const key=JSON.stringify([centerId,month,type]);if(!months.has(key)){if(months.size>=8)months.clear();for(const cell of monthCells(month))day(centerId,cell.date,type);months.set(key,summarizeMonth(month,date=>day(centerId,date,type)));}return months.get(key);}};
}
