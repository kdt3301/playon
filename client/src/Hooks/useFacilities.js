import { useMemo } from 'react';
import useProgramData from './useProgramData.js';
import useQuery from './useQuery.js';
import { programStore } from '../Services/programState.js';
import { getFacilities,getFacility,getFacilitySlots } from '../Services/facilityApi.js';
import { resolveQueryData } from '../Services/queryState.js';
const load=({id:request})=>request.facilityId?getFacility({id:request.facilityId,date:request.date}):getFacilities({id:request.date});
const loadSlots=({id:request})=>request.facilityId?getFacilitySlots(request):Promise.resolve([]);
export default function useFacilities(facilityId,date){
 useProgramData();const request=useMemo(()=>({facilityId,date}),[facilityId,date]),query=useQuery(load,request);
 return import.meta.env.DEV?{...resolveQueryData(facilityId?programStore.getFacility(facilityId,date):programStore.getFacilities(date)),reload:query.reload}:query;
}
export function useFacilitySlots(facilityId,date){
 useProgramData();const request=useMemo(()=>({facilityId,date}),[facilityId,date]),query=useQuery(loadSlots,request);
 return import.meta.env.DEV?{...resolveQueryData(facilityId?programStore.getFacilitySlots(facilityId,date):[]),reload:query.reload}:query;
}
