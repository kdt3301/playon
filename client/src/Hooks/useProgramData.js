import { MOCK_MODE } from '../Services/apiClient.js';
import { governanceStore } from '../Services/governanceState.js';
import { useEffect,useState,useSyncExternalStore } from 'react';
import { programStore } from '../Services/programState.js';
import { centerApplicationStore } from '../Services/centerApplicationApi.js';
import useSession from './useSession.js';
import { roleOf } from '../Utils/roles.js';
import { serverMemberData } from '../Services/serverMemberData.js';
import { serverOperatorData } from '../Services/serverOperatorData.js';
import { serverAdminData } from '../Services/serverAdminData.js';
export default function useProgramData(){
 const governance=useSyncExternalStore(governanceStore.subscribe,governanceStore.getSnapshot,governanceStore.getServerSnapshot);
 const state=useSyncExternalStore(programStore.subscribe,programStore.getSnapshot,programStore.getServerSnapshot);
 const centers=useSyncExternalStore(centerApplicationStore.subscribe,centerApplicationStore.getSnapshot,centerApplicationStore.getServerSnapshot);
 const session=useSession();const [,tick]=useState(0);
 // 서버 모드: 일반 회원·센터 운영자 본인의 수강·대관·상담 내역 (Services/serverMemberData.js, 변경 후 자동 갱신)
 const member=useSyncExternalStore(serverMemberData.subscribe,serverMemberData.getSnapshot,serverMemberData.getServerSnapshot);
 const serverDashboard=!MOCK_MODE&&member?.status==='success'?member:null;
 // 서버 모드: 센터 운영자의 센터·프로그램·시설·승인 요청·상담, 회원의 센터 등록 신청 (Services/serverOperatorData.js)
 const operator=useSyncExternalStore(serverOperatorData.subscribe,serverOperatorData.getSnapshot,serverOperatorData.getServerSnapshot);
 const serverOperator=!MOCK_MODE?operator:null;
 // 서버 모드: 홈페이지 관리자의 센터 신청·센터·회원·프로그램·시설·승인 요청·조치 기록 (Services/serverAdminData.js)
 const adminData=useSyncExternalStore(serverAdminData.subscribe,serverAdminData.getSnapshot,serverAdminData.getServerSnapshot);
 useEffect(()=>{if(!MOCK_MODE)return;const timer=setInterval(()=>tick(value=>value+1),30000);return()=>clearInterval(timer);},[]);
 const mockMember=MOCK_MODE&&session.isMock&&['USER','CENTER_OPERATOR'].includes(roleOf(session.user));
 return {governance,session,state,centers,programs:MOCK_MODE?programStore.getPrograms():[],popular:MOCK_MODE?programStore.getPopular():[],dashboard:mockMember?programStore.getMyDashboard(session.user):serverDashboard,reservations:mockMember?programStore.getMyReservations(session.user):[],ownedCenters:MOCK_MODE?(session.isMock?programStore.getOwnedCenters(session.user):[]):(serverOperator?.centers||[]).filter(center=>center.canManage),ownedPrograms:MOCK_MODE?(session.isMock?programStore.getOwnedPrograms(session.user):[]):serverOperator?.programs||[],operator:serverOperator,admin:!MOCK_MODE?adminData:null};
}
