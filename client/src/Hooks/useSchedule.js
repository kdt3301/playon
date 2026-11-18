import { useEffect,useMemo,useState,useSyncExternalStore } from 'react';
import useQuery from './useQuery.js';
import { getScheduleMonth,getScheduleDay,scheduleCache } from '../Services/scheduleApi.js';
import { programStore } from '../Services/programState.js';
import { centerApplicationStore } from '../Services/centerApplicationApi.js';
import { resolveQueryData } from '../Services/queryState.js';
const loadMonth=({id:request})=>getScheduleMonth(request),loadDay=({id:request})=>getScheduleDay(request);
export default function useSchedule(centerId,month,date,type){
 const revision=useSyncExternalStore(programStore.subscribe,programStore.getSnapshot,programStore.getServerSnapshot),centers=useSyncExternalStore(centerApplicationStore.subscribe,centerApplicationStore.getSnapshot,centerApplicationStore.getServerSnapshot);
 const [clock,setClock]=useState(()=>Math.floor(Date.now()/30000)),[attempt,reload]=useState(0);
 useEffect(()=>{if(!import.meta.env.DEV)return;const timer=setInterval(()=>setClock(Math.floor(Date.now()/30000)),30000);return()=>clearInterval(timer);},[]);
 const monthRequest=useMemo(()=>({centerId,month,type}),[centerId,month,type]),dayRequest=useMemo(()=>({centerId,date,type}),[centerId,date,type]);
 const monthQuery=useQuery(loadMonth,monthRequest,{enabled:!import.meta.env.DEV}),dayQuery=useQuery(loadDay,dayRequest,{enabled:!import.meta.env.DEV});
 const result=useMemo(()=>{void revision;void centers;void clock;void attempt;return import.meta.env.DEV?{month:resolveQueryData(scheduleCache.month(centerId,month,type)),day:resolveQueryData(scheduleCache.day(centerId,date,type))}:null;},[revision,centers,clock,attempt,centerId,month,date,type]);
 return result?{month:{...result.month,reload:()=>reload(value=>value+1)},day:{...result.day,reload:()=>reload(value=>value+1)}}:{month:monthQuery,day:dayQuery};
}