import { useMemo } from 'react';
import useProgramData from './useProgramData.js';
import useQuery from './useQuery.js';
import { getOperatorApplicants } from '../Services/programApi.js';
const loadApplicants=({id:request})=>request.programId?getOperatorApplicants(request.programId):Promise.resolve([]);
export default function useOperatorApplicants(programId){
 const {state,session}=useProgramData();
 const request=useMemo(()=>({programId,viewer:session.user?.id,revision:state}),[programId,session.user?.id,state]);
 return useQuery(loadApplicants,request);
}
