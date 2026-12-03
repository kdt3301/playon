import { MOCK_MODE } from '../Services/apiClient.js';
import { useEffect,useMemo,useState,useSyncExternalStore } from 'react';
import useQuery from './useQuery.js';
import { getScheduleMonth,getScheduleDay,scheduleCache } from '../Services/scheduleApi.js';
import { programStore } from '../Services/programState.js';
import { centerApplicationStore } from '../Services/centerApplicationApi.js';
import { resolveQueryData } from '../Services/queryState.js';
const loadMonth=({id:request,signal})=>getScheduleMonth({...request,signal}),loadDay=({id:request,signal})=>getScheduleDay({...request,signal});
export default function useSchedule(centerId,month,date,type){
 const revision=useSyncExternalStore(programStore.subscribe,programStore.getSnapshot,programStore.getServerSnapshot),centers=useSyncExternalStore(centerApplicationStore.subscribe,centerApplicationStore.getSnapshot,centerApplicationStore.getServerSnapshot);
 const [clock,setClock]=useState(()=>Math.floor(Date.now()/30000)),[attempt,reload]=useState(0);
 useEffect(()=>{if(!MOCK_MODE)return;const timer=setInterval(()=>setClock(Math.floor(Date.now()/30000)),30000);return()=>clearInterval(timer);},[]);
 const monthRequest=useMemo(()=>({centerId,month,type}),[centerId,month,type]),dayRequest=useMemo(()=>({centerId,date,type}),[centerId,date,type]);
 const enabled=!MOCK_MODE&&Boolean(centerId);
 const monthQuery=useQuery(loadMonth,monthRequest,{enabled}),dayQuery=useQuery(loadDay,dayRequest,{enabled});
 const result=useMemo(()=>{void revision;void centers;void clock;void attempt;return MOCK_MODE?{month:resolveQueryData(centerId?scheduleCache.month(centerId,month,type):[]),day:resolveQueryData(centerId?scheduleCache.day(centerId,date,type):[])}:null;},[revision,centers,clock,attempt,centerId,month,date,type]);
 if(!MOCK_MODE&&!centerId)return{month:{status:'empty',data:[],error:null,reload:monthQuery.reload},day:{status:'empty',data:[],error:null,reload:dayQuery.reload}};
 return result?{month:{...result.month,reload:()=>reload(value=>value+1)},day:{...result.day,reload:()=>reload(value=>value+1)}}:{month:monthQuery,day:dayQuery};
}