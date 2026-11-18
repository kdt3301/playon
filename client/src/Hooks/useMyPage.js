import { useMemo } from 'react';
import useQuery from './useQuery.js';
import { getMemberDashboard } from '../Services/memberApi.js';
import useProgramData from './useProgramData.js';
import { resolveQueryData } from '../Services/queryState.js';
const loadDashboard=({id:request})=>getMemberDashboard(request);
export default function useMyPage(){
 const data=useProgramData(),session=data.session;
 const request=useMemo(()=>({user:session.user,isMock:session.isMock}),[session.user,session.isMock]);
 const query=useQuery(loadDashboard,request);
 return{session,dashboard:data.dashboard?{...resolveQueryData(data.dashboard),reload:query.reload}:query,ownedCenters:data.ownedCenters};
}
