import { governanceStore } from './governanceState.js';
import { requireProgramMockUser,withProgramWrite } from './programState.js';
import { mockAccounts } from '../Data/MockAccounts.js';
import { MOCK_MODE, api } from './apiClient.js';
// TODO: Replace with server-authorized, transactional request/review/moderation APIs.
// 서버 모드 (5-4): 운영자 공개 변경·센터 삭제 요청 POST /approval-requests { kind, targetId, public, reason }
export const requestApproval=payload=>!MOCK_MODE?api.post('/approval-requests',{kind:payload.kind,targetId:payload.id,public:payload.public,reason:payload.reason}):withProgramWrite(()=>governanceStore.request(requireProgramMockUser(),payload));
// 서버 모드 (5-5) 관리자 조치
//   승인 요청 심사 POST /admin/approval-requests/:id/reviews { status, reason }
//   센터 운영 중지·재개 PATCH /admin/centers/:id/operation { suspended, reason }
//   회원 이용 제한·해제 PATCH /admin/members/:id/restriction { restricted, reason }
const contentPath=(kind,id)=>`/admin/${kind==='program'?'programs':'facilities'}/${encodeURIComponent(id)}`;
export const reviewApproval=({id,status,reason})=>!MOCK_MODE?api.post(`/admin/approval-requests/${encodeURIComponent(id)}/reviews`,{status,...(reason?{reason}:{})}):withProgramWrite(()=>governanceStore.review(requireProgramMockUser(),id,status,reason));
export const moderateContent=({kind,id,restricted,reason})=>!MOCK_MODE?api.patch(`${contentPath(kind,id)}/restriction`,{restricted,reason}):withProgramWrite(()=>governanceStore.force(requireProgramMockUser(),kind,id,restricted,reason));
// 서버 모드 콘텐츠 감독 버튼 (사용자 결정: 상황별로 나눔)
//   공개 중 → 강제 제한 / 제한 중 → 제한 해제(제한 전 상태로 복원) / 제한 없이 비공개 → 관리자 공개 전환
export const superviseContent=({kind,id,action,reason})=>action==='publish'?api.patch(`${contentPath(kind,id)}/visibility`,{public:true,reason}):moderateContent({kind,id,restricted:action==='restrict',reason});
export const moderateCenter=({id,suspended,reason})=>!MOCK_MODE?api.patch(`/admin/centers/${encodeURIComponent(id)}/operation`,{suspended,reason}):withProgramWrite(()=>governanceStore.centerAction(requireProgramMockUser(),id,suspended,reason));
export const moderateMember=({id,restricted,reason})=>!MOCK_MODE?api.patch(`/admin/members/${encodeURIComponent(id)}/restriction`,{restricted,reason}):withProgramWrite(()=>{if(!mockAccounts.some(row=>row.id===id))throw new Error('회원을 찾을 수 없습니다.');return governanceStore.memberAction(requireProgramMockUser(),id,restricted,reason);});
export const getApprovalRequests=async({signal}={})=>MOCK_MODE?governanceStore.requestsFor(requireProgramMockUser()):(await api.get('/approval-requests',{signal})).items;
